export interface ValidParticipant {
  id: string;
  name: string;
  email: string;
  exclude: string[];
}
export function validateRows(rows: Record<string, string | undefined>[]): {
  participants: ValidParticipant[];
  errors: string[];
  warnings: string[];
};
export function diffParticipantsWithDraw(
  pairs: { giver: { email: string } }[],
  participants: { email: string }[],
): { added: string[]; removed: string[] };
