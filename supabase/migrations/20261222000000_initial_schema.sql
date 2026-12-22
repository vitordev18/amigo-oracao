create table public.events (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (length(btrim(name)) > 0),
  reveal_date   text not null default '',   -- texto livre, como na CLI
  reveal_clock  text not null default '',
  verse         text not null default '',
  logo_url      text not null default '' check (logo_url = '' or logo_url ~ '^https://'),
  draw_mode     text not null default 'cycle' check (draw_mode in ('cycle', 'free')),
  provider      text not null default 'brevo' check (provider in ('brevo', 'resend', 'smtp')),
  sender_name   text not null default 'Amigo Oração',
  sender_email  text not null default '',
  reply_to      text not null default '',
  status        text not null default 'draft' check (status in ('draft', 'drawn', 'sending', 'sent')),
  created_at    timestamptz not null default now()
);
create index events_owner_id_idx on public.events (owner_id);

create table public.participants (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  name       text not null check (length(btrim(name)) > 0),
  email      text not null check (email = lower(btrim(email))),
  excludes   text[] not null default '{}',   -- e-mails
  created_at timestamptz not null default now(),
  unique (event_id, email)
);

create table public.draws (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events (id) on delete cascade,
  mode             text not null check (mode in ('cycle', 'free')),
  attempts         integer not null check (attempts > 0),
  fingerprint      text not null,
  total            integer not null check (total >= 2),
  structure_audit  jsonb not null,
  generated_at     timestamptz not null default now(),
  superseded_at    timestamptz,          -- preenchido quando um novo sorteio substitui este
  send_lease_until timestamptz           -- trava contra dois lotes simultâneos
);
create unique index draws_one_active_idx on public.draws (event_id) where superseded_at is null;
create index draws_event_id_idx on public.draws (event_id);

-- Nome e e-mail são copiados no momento do sorteio: o fingerprint e a detecção
-- de lista alterada precisam sobreviver a edições e exclusões de participantes.
create table public.draw_pairs (
  id                      uuid primary key default gen_random_uuid(),
  draw_id                 uuid not null references public.draws (id) on delete cascade,
  giver_participant_id    uuid references public.participants (id) on delete set null,
  receiver_participant_id uuid references public.participants (id) on delete set null,
  giver_name              text not null,
  giver_email             text not null,
  receiver_name           text not null,
  receiver_email          text not null,
  check (giver_email <> receiver_email),
  unique (draw_id, giver_email),
  unique (draw_id, receiver_email)
);
create index draw_pairs_giver_idx on public.draw_pairs (giver_participant_id);
create index draw_pairs_receiver_idx on public.draw_pairs (receiver_participant_id);

create table public.send_logs (
  id                bigint generated always as identity primary key,
  event_id          uuid not null references public.events (id) on delete cascade,
  draw_fingerprint  text not null,
  participant_email text not null,
  participant_name  text not null,
  status            text not null check (status in ('simulated', 'sent', 'failed')),
  attempts          integer not null default 0,
  message_id        text,
  error             text,
  created_at        timestamptz not null default now()
);
create index send_logs_lookup_idx
  on public.send_logs (event_id, draw_fingerprint, participant_email);
create unique index send_logs_sent_once_idx
  on public.send_logs (event_id, draw_fingerprint, participant_email) where status = 'sent';

-- ── RLS e privilégios ──────────────────────────────────────────────
alter table public.events       enable row level security;
alter table public.participants enable row level security;
alter table public.draws        enable row level security;
alter table public.draw_pairs   enable row level security;   -- sem policy: nega tudo
alter table public.send_logs    enable row level security;

revoke all on public.events, public.participants, public.draws,
              public.draw_pairs, public.send_logs from anon, authenticated;
grant all on public.events, public.participants, public.draws,
             public.draw_pairs, public.send_logs to service_role;

grant select, delete on public.events to authenticated;
grant insert (name, reveal_date, reveal_clock, verse, logo_url, draw_mode,
              provider, sender_name, sender_email, reply_to),
      update (name, reveal_date, reveal_clock, verse, logo_url, draw_mode,
              provider, sender_name, sender_email, reply_to)
  on public.events to authenticated;
grant select, insert, update, delete on public.participants to authenticated;
grant select on public.draws, public.send_logs to authenticated;

create policy events_owner on public.events for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy participants_owner on public.participants for all to authenticated
  using (event_id in (select id from public.events where owner_id = (select auth.uid())))
  with check (event_id in (select id from public.events where owner_id = (select auth.uid())));

create policy draws_owner_read on public.draws for select to authenticated
  using (event_id in (select id from public.events where owner_id = (select auth.uid())));

create policy send_logs_owner_read on public.send_logs for select to authenticated
  using (event_id in (select id from public.events where owner_id = (select auth.uid())));

-- ── Gravação atômica do sorteio (chamada só pela API) ──────────────
create function public.create_draw(
  p_event_id uuid, p_mode text, p_attempts integer, p_fingerprint text,
  p_structure jsonb, p_pairs jsonb, p_force boolean default false
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_old public.draws;
  v_new uuid;
begin
  perform 1 from public.events where id = p_event_id for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;

  select * into v_old from public.draws
   where event_id = p_event_id and superseded_at is null for update;

  if found then
    if exists (select 1 from public.send_logs
                where event_id = p_event_id
                  and draw_fingerprint = v_old.fingerprint and status = 'sent') then
      raise exception 'DRAW_ALREADY_SENT';
    end if;
    if v_old.send_lease_until > now() then raise exception 'SEND_IN_PROGRESS'; end if;
    if not p_force then raise exception 'DRAW_EXISTS'; end if;
    update public.draws set superseded_at = now() where id = v_old.id;
  end if;

  insert into public.draws (event_id, mode, attempts, fingerprint, total, structure_audit)
  values (p_event_id, p_mode, p_attempts, p_fingerprint,
          jsonb_array_length(p_pairs), p_structure)
  returning id into v_new;

  insert into public.draw_pairs (draw_id, giver_participant_id, receiver_participant_id,
                                 giver_name, giver_email, receiver_name, receiver_email)
  select v_new, x.giver_id, x.receiver_id,
         x.giver_name, x.giver_email, x.receiver_name, x.receiver_email
    from jsonb_to_recordset(p_pairs) as x(
      giver_id uuid, receiver_id uuid, giver_name text, giver_email text,
      receiver_name text, receiver_email text);

  update public.events set status = 'drawn' where id = p_event_id;
  return v_new;
end;
$$;

revoke execute on function public.create_draw(uuid, text, integer, text, jsonb, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.create_draw(uuid, text, integer, text, jsonb, jsonb, boolean)
  to service_role;
