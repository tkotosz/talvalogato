import { load, type Cheerio, type CheerioAPI } from 'cheerio/slim';
import type { AnyNode } from 'domhandler';
import type { Course, CourseKind, DishDetails } from '../core/types.ts';
import { courseAllergens } from './allergens.ts';

export const teletal = 'https://www.teletal.hu';
const courseHeading = 'h1.uk-article-title:not(.uk-background-secondary)';
const courseKinds = new Map<string, CourseKind>([
  ['leves', 'soup'],
  ['foetel', 'main'],
  ['desszert', 'dessert'],
  ['sutemeny', 'dessert'],
  ['joghurt', 'dessert'],
  ['savanyusag', 'side'],
  ['koret', 'side'],
]);
const cleanText = (value: string | undefined) => value?.replace(/\s+/g, ' ').trim() ?? '';
const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function photoUrl(image: Cheerio<AnyNode>): string | null {
  const entries =
    image
      .attr('srcset')
      ?.split(',')
      .map(value => value.trim().split(/\s+/)) ?? [];
  const source = entries.find(([, width]) => width === '640w')?.[0] ?? entries[0]?.[0] ?? image.attr('src');
  if (!source) return null;
  try {
    const url = new URL(source, teletal);
    return url.origin === teletal && url.pathname.startsWith('/etel_kepek/') ? url.href : null;
  } catch {
    return null;
  }
}

const labelText = (value: string) => plain(cleanText(value)).replace(/[^a-z]/g, '');

/** The bold row labels in `scope` that read `label` once normalized by `labelText`, such as "allergenek" for "Allergének:". */
function labels($: CheerioAPI, scope: Cheerio<AnyNode>, label: string): Cheerio<AnyNode> {
  return scope.find('strong').filter((_, node) => labelText($(node).text()) === label);
}

/**
 * The values Teletál shows after a bold label in a course's details, such as `<span><strong>Allergének:</strong></span>
 * <span>Glutén, Tej</span>`. A label whose value is not where Teletál puts it gives null.
 */
function labeledValues($: CheerioAPI, course: Cheerio<AnyNode>, label: string): (Cheerio<AnyNode> | null)[] {
  return labels($, course, label)
    .toArray()
    .map(title => {
      const value = $(title).parent().next('span');
      return value.length ? value : null;
    });
}

interface CourseReading {
  course: Course;
  /** Allergen names and bold ingredients that matched no allergen. */
  unknownAllergens: string[];
}

function readComponents($: CheerioAPI): CourseReading[] {
  const headings = $(courseHeading).toArray();
  const servings = $('.en_adag')
    .toArray()
    .map(element => cleanText($(element).text()))
    .filter(value => /kcal/i.test(value));
  if (!servings.length || headings.length !== servings.length) return [];
  // A course can come in parts, such as a pasta and its cheese, each with a net weight, an ingredient list and an allergen
  // list. When an allergen row on the page belongs to no course, no course's allergens are trusted.
  const scopes = headings.map(heading => $(heading).nextUntil('h1, h2'));
  const pageRows = labels($, $.root(), 'allergenek').length;
  const courseRows = scopes.reduce((sum, scope) => sum + labels($, scope, 'allergenek').length, 0);
  const rowsPairUp = pageRows === courseRows;
  return servings
    .map((value, index): CourseReading => {
      const heading = $(headings[index]);
      const label = plain(cleanText(heading.prevAll('h2').first().text())).match(/\(\d+\)\s+(.+)$/)?.[1];
      const course = scopes[index]!;
      const images = course.filter('img').add(course.find('img'));
      const photo =
        images
          .toArray()
          .map(image => photoUrl($(image)))
          .find(Boolean) ?? null;
      const ingredients = labeledValues($, course, 'osszetevok').filter(value => value !== null);
      const allergenLists = labeledValues($, course, 'allergenek');
      // Every part needs its own allergen list; a part without one leaves the course's allergens unknown.
      const parts = Math.max(labels($, course, 'nettosuly').length, ingredients.length, allergenLists.length);
      const complete = rowsPairUp && allergenLists.length === parts && allergenLists.every(list => list !== null);
      const { allergens, unknown } = courseAllergens(
        complete ? allergenLists.map(list => cleanText(list!.text())) : [],
        ingredients.flatMap(list =>
          list
            .find('strong, b')
            .toArray()
            .map(node => cleanText($(node).text()))
            .filter(Boolean),
        ),
      );
      return {
        course: {
          name: cleanText(heading.text()),
          kcal: Number(
            value
              .replace(/kcal\s*$/i, '')
              .trim()
              .replaceAll(',', '') || NaN,
          ),
          kind: label === undefined ? undefined : courseKinds.get(label),
          photo,
          allergens,
          ingredients:
            ingredients
              .map(list => cleanText(list.text()))
              .filter(Boolean)
              .join('; ') || null,
        },
        unknownAllergens: unknown,
      };
    })
    .filter(({ course }) => Number.isFinite(course.kcal) && course.kcal >= 0);
}

/** Whether `html` is the page of a dish, rather than an error or an empty answer. */
export const isDishPage = (html: string): boolean => load(html)(courseHeading).length > 0;

/**
 * Reads the page Teletál shows for one menu line: its courses with their calories, photos, ingredients and allergens. `warn`
 * receives the allergen names and bold ingredients that matched no allergen, so the word lists in `allergens.ts` can be
 * extended.
 */
export function readDishPage(id: string, html: string, warn: (message: string) => void = console.warn): DishDetails {
  const $ = load(html);
  const readings = readComponents($);
  const unknown = readings.flatMap(reading => reading.unknownAllergens);
  if (unknown.length) warn(`${id}: unknown allergen words, allergens left unknown: ${unknown.join(', ')}`);
  const components = readings.map(reading => reading.course);
  if (!components.length || components.length !== $(courseHeading).length) return { id, kcal: null };
  return {
    id,
    kcal: Math.round(components.reduce((sum, course) => sum + course.kcal, 0) * 10) / 10,
    components,
    photo: components.find(course => course.photo)?.photo ?? null,
  };
}
