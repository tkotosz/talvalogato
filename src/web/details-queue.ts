import type { DishDetails } from '../core/types.ts';

/** Who asks for details, the most urgent first: the cards on screen, then the dishes already on the plan. */
const askers = ['cards', 'plan'] as const;
export type Asker = (typeof askers)[number];

/** What came of asking for a dish: its details, or `failed`. */
export type DetailsAnswer = DishDetails | 'failed';

/**
 * Loads details one dish at a time. Each asker replaces its own list, so what is no longer wanted and has not started is
 * never requested. A dish is loaded once; a failed one waits for `retry`.
 */
export function createDetailsQueue(
  load: (key: string) => Promise<DishDetails>,
  onAnswer: (key: string, answer: DetailsAnswer | undefined) => void,
) {
  const wanted: Record<Asker, string[]> = { cards: [], plan: [] };
  const answered = new Set<string>();
  let loading = false;

  async function next(): Promise<void> {
    const key = askers.flatMap(asker => wanted[asker]).find(candidate => !answered.has(candidate));
    if (loading || key === undefined) return;
    loading = true;
    const answer = await load(key).catch(() => 'failed' as const);
    loading = false;
    answered.add(key);
    onAnswer(key, answer);
    void next();
  }

  return {
    want(asker: Asker, keys: string[]): void {
      wanted[asker] = keys;
      void next();
    },
    retry(key: string): void {
      answered.delete(key);
      onAnswer(key, undefined);
      void next();
    },
  };
}
