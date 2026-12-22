import { draw, drawStructure, fingerprint } from '../../../src/draw.js';
import { validateList, type Participant } from '../../_lib/domain.js';
import { ApiError } from '../../_lib/http.js';
import { route } from '../../_lib/route.js';

type Pair = { giver: Participant; receiver: Participant };

const CONFLICTS: Record<string, string> = {
  DRAW_EXISTS: 'Já existe um sorteio. Envie force=true para sortear de novo.',
  DRAW_ALREADY_SENT: 'E-mails já foram enviados: este sorteio não pode ser refeito.',
  SEND_IN_PROGRESS: 'Há um envio em andamento.',
};

export const handler = route(async ({ event, db, body }) => {
  const rows = await db.listParticipants(event.id);
  const { participants, errors } = validateList(rows);
  if (!errors.length && participants.length < 2) {
    errors.push('São necessários ao menos 2 participantes para sortear.');
  }
  if (errors.length) throw new ApiError(400, 'Corrija a lista antes de sortear.', errors);

  let result;
  try {
    // draw() runs verifyDraw() before returning.
    result = draw(participants, { mode: event.draw_mode });
  } catch (error) {
    const message = (error as Error).message;
    if (message.startsWith('Não foi possível')) throw new ApiError(400, message);
    throw error;
  }

  const { pairs, attempts, mode } = result;
  const structure = drawStructure(pairs);
  const hash = fingerprint(pairs);
  const idByEmail = new Map(rows.map((r) => [r.email, r.id]));

  const code = await db.createDraw({
    p_event_id: event.id,
    p_mode: mode,
    p_attempts: attempts,
    p_fingerprint: hash,
    p_structure: structure,
    p_pairs: pairs.map(({ giver, receiver }: Pair) => ({
      giver_id: idByEmail.get(giver.email)!,
      receiver_id: idByEmail.get(receiver.email)!,
      giver_name: giver.name,
      giver_email: giver.email,
      receiver_name: receiver.name,
      receiver_email: receiver.email,
    })),
    p_force: body.force === true,
  });
  if (code) throw new ApiError(409, CONFLICTS[code] ?? code);

  return { total: pairs.length, mode, attempts, structure, fingerprint: hash };
});

export const POST = (req: Request) => handler(req);
