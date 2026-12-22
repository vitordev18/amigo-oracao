-- RLS and create_draw checks. Runs in a transaction and rolls back; any failure raises.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'rls-a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-b@example.com');

create function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm like p_like then return; end if;
    raise exception 'wrong error for [%]: %', p_sql, sqlerrm;
  end;
  raise exception 'expected error for [%]', p_sql;
end $$;

-- organizer A creates an event
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
insert into public.events (name) values ('RLS test');
insert into public.participants (event_id, name, email)
  select id, n, n || '@example.com' from public.events, unnest(array['ana', 'bia']) n
   where name = 'RLS test';
select set_config('test.event', (select id::text from public.events where name = 'RLS test'), true);

-- service_role seals the draw
reset role;
set local role service_role;
create temp table pairs on commit drop as select '[
  {"giver_name":"ana","giver_email":"ana@example.com","receiver_name":"bia","receiver_email":"bia@example.com"},
  {"giver_name":"bia","giver_email":"bia@example.com","receiver_name":"ana","receiver_email":"ana@example.com"}
]'::jsonb as p;
select public.create_draw(current_setting('test.event')::uuid, 'cycle', 1, 'fp1', '{}', p) from pairs;
select pg_temp.expect_error(format(
  'select public.create_draw(%L, ''cycle'', 1, ''fp2'', ''{}'', %L)',
  current_setting('test.event'), p), 'DRAW_EXISTS') from pairs;
insert into public.send_logs (event_id, draw_fingerprint, participant_email, participant_name, status)
  values (current_setting('test.event')::uuid, 'fp1', 'ana@example.com', 'ana', 'sent');
select pg_temp.expect_error(format(
  'select public.create_draw(%L, ''cycle'', 1, ''fp2'', ''{}'', %L, true)',
  current_setting('test.event'), p), 'DRAW_ALREADY_SENT') from pairs;

-- A: reads own audit and log, never the pairs
reset role;
set local role authenticated;
do $$ begin
  assert (select count(*) from public.draws) = 1, 'owner must see own draw';
  assert (select count(*) from public.send_logs) = 1, 'owner must see own log';
end $$;
select pg_temp.expect_error('select * from public.draw_pairs', 'permission denied%');
select pg_temp.expect_error('update public.events set status = ''sent''', 'permission denied%');
select pg_temp.expect_error('delete from public.send_logs', 'permission denied%');
select pg_temp.expect_error(
  'select public.create_draw(gen_random_uuid(), ''cycle'', 1, ''x'', ''{}'', ''[]'')',
  'permission denied%');

-- B: sees and changes nothing of A
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}';
do $$
declare n bigint;
begin
  assert (select count(*) from public.events) = 0, 'cross-user events';
  assert (select count(*) from public.participants) = 0, 'cross-user participants';
  assert (select count(*) from public.draws) = 0, 'cross-user draws';
  assert (select count(*) from public.send_logs) = 0, 'cross-user logs';
  update public.events set name = 'hijack';
  get diagnostics n = row_count;
  assert n = 0, 'cross-user update';
  delete from public.participants;
  get diagnostics n = row_count;
  assert n = 0, 'cross-user delete';
end $$;
select pg_temp.expect_error(format(
  'insert into public.participants (event_id, name, email) values (%L, ''x'', ''x@example.com'')',
  current_setting('test.event')), '%row-level security%');

-- anon: no access at all
reset role;
set local role anon;
select pg_temp.expect_error('select * from public.events', 'permission denied%');
select pg_temp.expect_error('select * from public.draw_pairs', 'permission denied%');

reset role;
select 'RLS OK' as result;
rollback;
