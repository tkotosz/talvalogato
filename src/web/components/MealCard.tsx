import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Flame } from 'lucide-react';
import { dishCodePattern, menuCourseNames, splitDishName } from '../../core/planning.ts';
import type { Dish, MenuOption, WeekKey } from '../../core/types.ts';
import { calories, money } from '../format.ts';
import { AllergenNames, DetailsStatus, DishCalories, Ingredients } from './DishDetails.tsx';

const menuCoverage = new Map([
  ['Z10', '5 étkezés'],
  ['Z11', '4 étkezés a 8 órás étkezési időszakra'],
  ['IR', 'Ebéd és vacsora'],
  ['IRN', '6 étkezés, ebédtől másnap tízóraiig'],
]);
const coursePlaceholders: Record<string, string> = {
  soup: '/meal-placeholder-soup.webp',
  main: '/meal-placeholder-main.webp',
  third: '/meal-placeholder-third.webp',
};

interface PhotoCourse {
  name: string;
  kind?: string;
  photo?: string | null;
}

/** What a dish shows photos of: a set menu each of its courses, a single dish itself. */
export function photoCourses(dish: Dish): PhotoCourse[] {
  if (dish.course) return [{ name: dish.name, kind: dish.course, photo: dish.photo }];
  if (dish.components?.length) return dish.components;
  // Until the details load, the name tells a soup from the other courses.
  const names = dish.unnamed ? [dish.menuName] : menuCourseNames(dish);
  return names.map(name => ({ name, kind: /leves(?!\p{L})/iu.test(name) ? 'soup' : 'main' }));
}

/** One photo per course: side by side for two courses, a gallery for more. */
export function MealPhotos({ courses, children }: { courses: PhotoCourse[]; children?: ReactNode }) {
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const count = courses.length;
  const gallery = count > 2;
  const current = Math.min(active, count - 1);
  const visibleCourses = gallery ? [courses[current]!] : courses;
  const changePhoto = (offset: number) => setActive((current + offset + count) % count);
  const keepCardStill = (event: React.PointerEvent) => event.stopPropagation();

  return (
    <div role={gallery ? 'group' : undefined} aria-label={gallery ? 'A fogások fotói' : undefined}>
      <div className={`meal-cover${count === 2 ? ' split-cover' : ''}`}>
        {visibleCourses.map((course, index) => {
          const { photo } = course;
          const showPhoto = photo && !failed.includes(photo);
          const placeholder = coursePlaceholders[course.kind ?? ''] ?? coursePlaceholders.third;
          return (
            <img
              key={gallery ? current : index}
              className={showPhoto ? undefined : 'course-placeholder'}
              src={showPhoto ? photo : placeholder}
              alt={showPhoto ? '' : `Illusztráció, a fogás fotója nem érhető el: ${course.name}`}
              draggable="false"
              onError={showPhoto ? () => setFailed(current => [...current, photo]) : undefined}
            />
          );
        })}
        {children}
        {gallery && (
          <div className="meal-gallery-controls">
            <button
              type="button"
              aria-label="Előző fogás fotója"
              onPointerDownCapture={keepCardStill}
              onClick={() => changePhoto(-1)}
            >
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <div className="meal-gallery-dots" aria-hidden="true">
              {courses.map((_, index) => (
                <span key={index} className={index === current ? 'active' : undefined} />
              ))}
            </div>
            <button
              type="button"
              aria-label="Következő fogás fotója"
              onPointerDownCapture={keepCardStill}
              onClick={() => changePhoto(1)}
            >
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {gallery && (
        <p className="meal-gallery-caption" role="status">
          <span>{courses[current]!.name}</span>
          <span>
            {current + 1}/{count}
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * The line of a dish on Teletál's weekly menu page, which has an anchor for every line, or null when the week, code or day
 * is not in its expected form.
 */
function teletalLineUrl(week: WeekKey, { code, day }: Pick<Dish, 'code' | 'day'>): string | null {
  const weekNumber = /^\d{4}-W(\d{2})$/.exec(week)?.[1];
  if (!weekNumber || !dishCodePattern.test(code) || !Number.isInteger(day) || day < 1 || day > 7) return null;
  return `https://www.teletal.hu/etlap/${Number(weekNumber)}#${code}_${Number(day)}`;
}

/** The allergens Teletál lists for a card's dishes, with a link to check them on Teletál where there is one. */
export function AllergenLine({ option, teletalUrl }: { option: MenuOption; teletalUrl?: string | null }) {
  return (
    <p className="meal-allergens" lang="hu">
      <span>Allergének a Teletál szerint:</span> <AllergenNames dishes={option.dishes} />
      {teletalUrl && (
        <>
          {' · '}
          {/* The card is dragged by the pointer; the link keeps it still. */}
          <a href={teletalUrl} target="_blank" rel="noreferrer" onPointerDownCapture={event => event.stopPropagation()}>
            Ellenőrzés a Teletálon <ExternalLink size={13} aria-hidden="true" />
          </a>
        </>
      )}
    </p>
  );
}

/**
 * A Teletál menu with its courses, or a single dish for a custom-day course, with calories, allergens and price.
 * `teletalWeek` adds a link to the line on Teletál; the demo leaves it out, because its dishes are invented.
 */
export function MealCard({
  option,
  priceTarget = null,
  teletalWeek = null,
}: {
  option: MenuOption;
  /** Forints a card may cost before its price shows as over what the weekly spending limit leaves, or null. */
  priceTarget?: number | null;
  teletalWeek?: WeekKey | null;
}) {
  const { title, price } = option;
  const dish = option.dishes[0]!;
  const { code, menuName, category, course, components } = dish;
  // A single dish is named after itself; its Teletál group goes into a tag.
  const single = Boolean(course);
  // A single dish's title leaves out Teletál's parenthesized description, which gets its own line.
  const dishName = splitDishName(title);
  const name = single ? dishName.title : menuName;
  const showGroup = category !== name;
  const coverage = menuCoverage.get(code);
  return (
    <article className="meal-card">
      <MealPhotos courses={photoCourses(dish)}>
        {showGroup && (
          <div className="meal-tags">
            <span className="meal-tag tag-group">{category}</span>
          </div>
        )}
      </MealPhotos>
      <div className="meal-content">
        <h2 lang="hu">
          <span className="meal-code">{code}</span>
          {name !== code ? ` ${name}` : null}
        </h2>
        {coverage && <p className="meal-dish">{coverage}</p>}
        {single && dishName.description && (
          <p className="meal-dish" lang="hu">
            {dishName.description}
          </p>
        )}
        {dish.unnamed && <p className="meal-dish">A letöltött étlapban nincs benne, mi lesz ezen a napon.</p>}
        {!single && !dish.unnamed && (
          <ul className="course-list" aria-label="A menü fogásai">
            {menuCourseNames(dish).map((name, index) => (
              <li key={index}>
                <span lang="hu">{name}</span>
                {components?.[index] && <span>{calories(components[index].kcal)}</span>}
              </li>
            ))}
          </ul>
        )}
        <DetailsStatus dishes={option.dishes} />
        <Ingredients dishes={option.dishes} />
        <AllergenLine option={option} teletalUrl={teletalWeek ? teletalLineUrl(teletalWeek, dish) : null} />
        <div className="meal-meta">
          <span className="calorie-badge">
            <Flame size={17} />
            <DishCalories dish={dish} />
          </span>
          <span className={priceTarget !== null && price > priceTarget ? 'price-badge over-target' : 'price-badge'}>
            {money(price)}
          </span>
        </div>
      </div>
    </article>
  );
}
