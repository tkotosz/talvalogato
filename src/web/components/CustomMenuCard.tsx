import { Flame, Sparkles } from 'lucide-react';
import { calorieSum } from '../../core/calories.ts';
import { groupedDishes } from '../../core/custom.ts';
import { menuCourseNames } from '../../core/planning.ts';
import type { MenuOption } from '../../core/types.ts';
import { caloriesTotal, money } from '../format.ts';
import { DetailsStatus, DishCalories, Ingredients } from './DishDetails.tsx';
import { AllergenLine, MealPhotos, photoCourses } from './MealCard.tsx';

/** How many portions a line orders, written before it when more than one, such as "2 × ". */
export function portionsPrefix(quantity: number): string {
  return quantity > 1 ? `${quantity} × ` : '';
}

/** The code a combined day goes by: its Teletál set menu's code, or SM for a menu built course by course. */
export function menuCode(option: MenuOption): string {
  return option.dishes.find(dish => !dish.course)?.code ?? 'SM';
}

/** A combined day, saved or generated: its dishes with their Teletál codes, and the totals. */
export function CustomMenuCard({
  option,
  generated = false,
}: {
  option: MenuOption;
  /** A menu the app put together and the user has not accepted yet. */
  generated?: boolean;
}) {
  // Portions of the same dish are one line.
  const lines = groupedDishes(option.dishes);
  const photos = lines.flatMap(line => photoCourses(line.dish));
  return (
    <article className="meal-card">
      <MealPhotos courses={photos} />
      <div className="meal-content">
        <h2 lang="hu">
          {generated ? (
            <>
              <Sparkles size={22} className="idea-icon" aria-hidden="true" /> Ötlet a napodhoz
            </>
          ) : (
            <>
              <span className="meal-code">{menuCode(option)}</span> {option.title}
            </>
          )}
        </h2>
        <ul className="course-list" aria-label="A menü fogásai">
          {lines.map(({ dish, quantity }, index) => (
            <li key={index}>
              <span lang="hu" className="custom-dish">
                <span className="meal-code">{dish.code}</span>
                {dish.course ? (
                  <span>
                    {portionsPrefix(quantity)}
                    {dish.name}
                  </span>
                ) : (
                  // A Teletál set menu: its name, then its courses.
                  <span>
                    <span className="custom-dish-menu">
                      {portionsPrefix(quantity)}
                      {dish.menuName}
                    </span>
                    {menuCourseNames(dish).map(course => (
                      <span key={course} className="custom-dish-course">
                        {course}
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <span>
                <DishCalories dish={dish} quantity={quantity} />
              </span>
            </li>
          ))}
        </ul>
        <DetailsStatus dishes={option.dishes} />
        <Ingredients dishes={lines.map(line => line.dish)} />
        <AllergenLine option={option} />
        <div className="meal-meta">
          <span className="calorie-badge">
            <Flame size={17} />
            {caloriesTotal(calorieSum(option.dishes))}
          </span>
          <span>{money(option.price)}</span>
        </div>
      </div>
    </article>
  );
}
