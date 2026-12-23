import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import type { Dish, DishDetails, WeekKey } from '../core/types.ts';
import { createDetailsQueue, type Asker, type DetailsAnswer } from './details-queue.ts';

/** Where a dish's details stand; `none` when they never load, as on the published site. */
export type DetailsState = 'loaded' | 'loading' | 'failed' | 'none';

export interface Details {
  stateOf(dish: Dish): DetailsState;
  /** Asks for the details of these dishes, in place of those the same asker wanted before. */
  want(asker: Asker, dishes: Dish[]): void;
  retry(dish: Dish): void;
}

export const DetailsContext = createContext<Details>({
  stateOf: dish => (dish.components ? 'loaded' : 'none'),
  want: () => {},
  retry: () => {},
});

const keyOf = (week: WeekKey, id: string) => `${week}/${id}`;

async function load(key: string): Promise<DishDetails> {
  const [week = '', id = ''] = key.split('/');
  const [day = '', code = ''] = id.split(':');
  const response = await fetch(`/api/details?${new URLSearchParams({ week, day, code })}`, {
    // Longer than the server waits for Teletál.
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as DishDetails;
}

/** Loads the details of the week's dishes as the screens and the plan ask for them, unless `enabled` is false. */
export function useDetails(week: WeekKey, enabled: boolean) {
  const [answers, setAnswers] = useState<Record<string, DetailsAnswer | undefined>>({});
  const [queue] = useState(() =>
    createDetailsQueue(load, (key, answer) => setAnswers(current => ({ ...current, [key]: answer }))),
  );
  const detailsOf = useCallback(
    (ofWeek: WeekKey, id: string) => {
      const answer = answers[keyOf(ofWeek, id)];
      return answer === 'failed' ? undefined : answer;
    },
    [answers],
  );
  const want = useCallback(
    (asker: Asker, dishes: Dish[]) =>
      queue.want(
        asker,
        dishes.map(dish => keyOf(week, dish.id)),
      ),
    [queue, week],
  );
  const context = useMemo<Details | null>(
    () =>
      enabled
        ? {
            stateOf: dish => (dish.components ? 'loaded' : answers[keyOf(week, dish.id)] === 'failed' ? 'failed' : 'loading'),
            want,
            retry: dish => queue.retry(keyOf(week, dish.id)),
          }
        : null,
    [enabled, answers, week, want, queue],
  );
  return { context, detailsOf };
}

/** Loads the details of those of `dishes` that lack them, in this order, while the calling component is on screen. */
function useWanted(want: Details['want'], asker: Asker, dishes: Dish[]): void {
  const missing = dishes.filter(dish => !dish.components);
  const ids = missing.map(dish => dish.id).join(' ');
  useEffect(() => {
    want(asker, missing);
    // The IDs stand for the dishes, which are new objects on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, asker, ids]);
  useEffect(() => () => want(asker, []), [want, asker]);
}

const wantNothing = () => {};

/** For a deck or list: its cards come before anything else. */
export function useWantedCards(dishes: Dish[]): void {
  useWanted(use(DetailsContext).want, 'cards', dishes);
}

/** For the planner itself, which provides the context. */
export function useWantedPlan({ context }: { context: Details | null }, dishes: Dish[]): void {
  useWanted(context?.want ?? wantNothing, 'plan', dishes);
}
