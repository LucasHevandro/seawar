// Primeiros passos: o roteiro de quem acabou de criar a conta. Cada passo é um gesto real no mar, conferido no
// servidor, e vale em qualquer ordem. Os textos ficam no cliente (client/src/tutor.ts).
export const TUTOR_STEPS = ['navegar', 'atacar', 'afundar', 'loja', 'missao', 'receber'] as const;
export type TutorStep = (typeof TUTOR_STEPS)[number];
/** Prêmio de cumprir todos, uma vez por conta. */
export const TUTOR_REWARD = { gold: 2000, pearls: 300 } as const;

/** Só contas criadas depois do roteiro têm este estado. `off`: o capitão pulou (dá para retomar nas Opções). */
export interface TutorState { d: TutorStep[]; off?: true }
export const newTutor = (): TutorState => ({ d: [] });
export const tutorNext = (t: TutorState | undefined): TutorStep | null => (t ? TUTOR_STEPS.find((k) => !t.d.includes(k)) ?? null : null);
export function normalizeTutor(raw: unknown): TutorState | undefined {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as TutorState).d)) return undefined;
  const t = raw as { d: unknown[]; off?: unknown };
  return { d: TUTOR_STEPS.filter((k) => t.d.includes(k)), ...(t.off === true ? { off: true as const } : {}) };
}
