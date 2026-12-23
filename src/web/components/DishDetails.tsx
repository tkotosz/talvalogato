import { use } from 'react';
import { RefreshCw } from 'lucide-react';
import { allergenList, optionAllergens } from '../../core/filters.ts';
import type { Dish } from '../../core/types.ts';
import { calories } from '../format.ts';
import { DetailsContext } from '../useDetails.ts';

/** The dish's calories, for `quantity` portions, or that they are still loading. */
export function DishCalories({ dish, quantity = 1 }: { dish: Dish; quantity?: number }) {
  const { stateOf } = use(DetailsContext);
  if (stateOf(dish) === 'loading') return <>… kcal</>;
  return <>{calories(Number.isFinite(dish.kcal) ? dish.kcal! * quantity : null)}</>;
}

/** The allergens Teletál lists for the dishes together, or that they are loading or unknown. */
export function AllergenNames({ dishes }: { dishes: Dish[] }) {
  const { stateOf } = use(DetailsContext);
  const allergens = optionAllergens({ dishes });
  if (allergens) return <>{allergens.length ? allergenList(allergens) : 'nincs feltüntetve'}</>;
  return <>{dishes.some(dish => stateOf(dish) === 'loading') ? 'betöltés…' : 'nincs adat'}</>;
}

/** Says that details are loading, or that some did not load, with a way to try again. Nothing once all have loaded. */
export function DetailsStatus({ dishes }: { dishes: Dish[] }) {
  const { stateOf, retry } = use(DetailsContext);
  const failed = dishes.filter(dish => stateOf(dish) === 'failed');
  if (failed.length) {
    return (
      <p className="details-status" role="status">
        A részletek nem töltődtek be.{' '}
        <button
          type="button"
          className="text-button"
          // The card is dragged by the pointer; the button keeps it still.
          onPointerDownCapture={event => event.stopPropagation()}
          onClick={() => failed.forEach(retry)}
        >
          <RefreshCw size={14} aria-hidden="true" /> Újra
        </button>
      </p>
    );
  }
  if (!dishes.some(dish => stateOf(dish) === 'loading')) return null;
  return (
    <p className="details-status">
      <span className="spinner" aria-hidden="true" /> Részletek betöltése…
    </p>
  );
}

/** The ingredient lists of the dishes' courses as Teletál writes them, folded until asked for. */
export function Ingredients({ dishes }: { dishes: Dish[] }) {
  const courses = dishes.flatMap(dish => dish.components ?? []).filter(course => course.ingredients);
  if (!courses.length) return null;
  return (
    <details className="meal-ingredients" onPointerDownCapture={event => event.stopPropagation()}>
      <summary>Összetevők a Teletál szerint</summary>
      <ul lang="hu">
        {courses.map((course, index) => (
          <li key={index}>
            {courses.length > 1 && <b>{course.name}: </b>}
            {course.ingredients}
          </li>
        ))}
      </ul>
    </details>
  );
}
