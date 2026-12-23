import { inAllergenOrder } from '../core/allergens.ts';
import { nextRandom } from '../core/generate.ts';
import type { Allergen, Course, CourseKind, CustomCourse, Day, Dish, MenuWeek, WeekKey } from '../core/types.ts';
import { addDays, isoWeek, mondayOfWeek, todayInBudapest } from '../core/weeks.ts';

// Invented menus, for trying the app without a spreadsheet: made-up dishes, prices, calories, ingredients and allergens, without
// photos. A week's menu depends only on its key, so it is the same on every visit.

/** An invented dish. */
interface Entry {
  name: string;
  kcal: number;
  price: number;
  ingredients: string;
  allergens: Allergen[];
}

const soups: Entry[] = [
  {
    name: 'Zöldborsóleves (galuskával)',
    kcal: 210,
    price: 890,
    ingredients: 'zöldborsó, sárgarépa, petrezselyem, galuska (búzaliszt, tojás), vaj',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Paradicsomleves (betűtésztával)',
    kcal: 190,
    price: 850,
    ingredients: 'paradicsom, zeller, cukor, betűtészta (durumbúzadara)',
    allergens: ['gluten', 'celery'],
  },
  {
    name: 'Csontleves (cérnametélttel, zöldségekkel)',
    kcal: 240,
    price: 950,
    ingredients: 'sertéscsont, sárgarépa, zeller, cérnametélt (búzaliszt, tojás)',
    allergens: ['gluten', 'egg', 'celery'],
  },
  {
    name: 'Sütőtökkrémleves (pirított tökmaggal)',
    kcal: 260,
    price: 990,
    ingredients: 'sütőtök, vöröshagyma, kókusztej, gyömbér, tökmag',
    allergens: [],
  },
  {
    name: 'Bableves (füstölt csülökkel)',
    kcal: 430,
    price: 1290,
    ingredients: 'tarkabab, füstölt sertéscsülök, sárgarépa, zeller, tejföl, búzaliszt',
    allergens: ['gluten', 'milk', 'celery'],
  },
  {
    name: 'Gombakrémleves',
    kcal: 280,
    price: 990,
    ingredients: 'csiperkegomba, tejszín, vaj, búzaliszt, petrezselyem',
    allergens: ['gluten', 'milk'],
  },
  {
    name: 'Karfiolleves (tejföllel)',
    kcal: 230,
    price: 920,
    ingredients: 'karfiol, sárgarépa, zeller, tejföl, búzaliszt',
    allergens: ['gluten', 'milk', 'celery'],
  },
  {
    name: 'Lencseleves (virslivel)',
    kcal: 390,
    price: 1190,
    ingredients: 'lencse, sertésvirsli, vöröshagyma, mustár, babérlevél',
    allergens: ['mustard'],
  },
  {
    name: 'Brokkolikrémleves (sajtos pirítóssal)',
    kcal: 310,
    price: 1050,
    ingredients: 'brokkoli, tejszín, kenyér (búzaliszt), trappista sajt',
    allergens: ['gluten', 'milk'],
  },
  {
    name: 'Krumplileves (kolbásszal)',
    kcal: 350,
    price: 1090,
    ingredients: 'burgonya, füstölt kolbász, pirospaprika, tejföl, zeller',
    allergens: ['milk', 'celery'],
  },
  {
    name: 'Hideg meggyleves',
    kcal: 270,
    price: 1090,
    ingredients: 'meggy, tejszín, cukor, fahéj, szegfűszeg',
    allergens: ['milk'],
  },
  {
    name: 'Zöldséges raguleves (csirkehússal)',
    kcal: 290,
    price: 1150,
    ingredients: 'csirkemell, sárgarépa, zöldborsó, zeller, tárkony',
    allergens: ['celery'],
  },
];

const mains: Entry[] = [
  {
    name: 'Rántott csirkemell (petrezselymes burgonyával)',
    kcal: 820,
    price: 2490,
    ingredients: 'csirkemell, búzaliszt, tojás, zsemlemorzsa, burgonya, petrezselyem',
    allergens: ['gluten', 'egg'],
  },
  {
    name: 'Paprikás csirke (nokedlivel)',
    kcal: 760,
    price: 2390,
    ingredients: 'csirkecomb, pirospaprika, tejföl, nokedli (búzaliszt, tojás)',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Sertéspörkölt (tarhonyával)',
    kcal: 840,
    price: 2590,
    ingredients: 'sertéslapocka, vöröshagyma, pirospaprika, tarhonya (búzaliszt, tojás)',
    allergens: ['gluten', 'egg'],
  },
  {
    name: 'Rakott krumpli',
    kcal: 720,
    price: 2190,
    ingredients: 'burgonya, tojás, füstölt kolbász, tejföl',
    allergens: ['egg', 'milk'],
  },
  {
    name: 'Töltött paprika (főtt burgonyával)',
    kcal: 690,
    price: 2290,
    ingredients: 'paprika, darált sertéshús, rizs, paradicsom, burgonya',
    allergens: [],
  },
  {
    name: 'Grillezett lazac (párolt zöldségekkel)',
    kcal: 540,
    price: 3290,
    ingredients: 'lazac, brokkoli, sárgarépa, citrom, vaj',
    allergens: ['fish', 'milk'],
  },
  {
    name: 'Bolognai spagetti',
    kcal: 780,
    price: 2190,
    ingredients: 'spagetti (durumbúzadara), darált marhahús, paradicsom, sárgarépa, zeller, parmezán',
    allergens: ['gluten', 'milk', 'celery'],
  },
  {
    name: 'Zöldséges rizottó (sajttal)',
    kcal: 610,
    price: 2090,
    ingredients: 'rizs, cukkini, zöldborsó, vaj, trappista sajt, fehérbor',
    allergens: ['milk', 'sulfites'],
  },
  {
    name: 'Csirkés-brokkolis penne',
    kcal: 650,
    price: 2190,
    ingredients: 'penne (durumbúzadara), csirkemell, brokkoli, tejszín, fokhagyma',
    allergens: ['gluten', 'milk'],
  },
  {
    name: 'Rántott sajt (rizzsel, tartármártással)',
    kcal: 880,
    price: 2390,
    ingredients: 'trappista sajt, búzaliszt, tojás, zsemlemorzsa, rizs, majonéz (tojás, mustár)',
    allergens: ['gluten', 'egg', 'milk', 'mustard'],
  },
  {
    name: 'Lecsó (kolbásszal, kenyérrel)',
    kcal: 590,
    price: 1890,
    ingredients: 'paprika, paradicsom, vöröshagyma, füstölt kolbász, kenyér (búzaliszt)',
    allergens: ['gluten'],
  },
  {
    name: 'Sült csirkecomb (hagymás törtburgonyával)',
    kcal: 810,
    price: 2490,
    ingredients: 'csirkecomb, burgonya, vöröshagyma, vaj, tej',
    allergens: ['milk'],
  },
  {
    name: 'Babgulyás',
    kcal: 620,
    price: 2090,
    ingredients: 'marhalábszár, tarkabab, burgonya, sárgarépa, zeller, csipetke (búzaliszt, tojás)',
    allergens: ['gluten', 'egg', 'celery'],
  },
  {
    name: 'Mákos tészta',
    kcal: 690,
    price: 1690,
    ingredients: 'tészta (búzaliszt, tojás), mák, porcukor, vaj',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Tökfőzelék (fasírttal)',
    kcal: 640,
    price: 2090,
    ingredients: 'tök, kapor, tejföl, búzaliszt, fasírt (darált sertéshús, tojás, zsemle)',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Sajtos-tejfölös lasagne',
    kcal: 830,
    price: 2390,
    ingredients: 'lasagne tészta (búzaliszt, tojás), darált sertéshús, paradicsom, tejföl, trappista sajt',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Pulykamell (grillezett zöldségekkel)',
    kcal: 470,
    price: 2590,
    ingredients: 'pulykamell, cukkini, padlizsán, paprika, olívaolaj',
    allergens: [],
  },
];

/** The Vega & vegán section's soups and mains; one soup and two mains are on every weekday. */
const veganSoups: Entry[] = [
  {
    name: 'Sárgarépa-gyömbérkrémleves',
    kcal: 220,
    price: 890,
    ingredients: 'sárgarépa, gyömbér, vöröshagyma, kókusztej, napraforgóolaj',
    allergens: [],
  },
  {
    name: 'Lencsés zöldségleves',
    kcal: 260,
    price: 950,
    ingredients: 'vöröslencse, sárgarépa, zeller, paradicsom, kömény',
    allergens: ['celery'],
  },
  {
    name: 'Céklakrémleves (tormával)',
    kcal: 200,
    price: 890,
    ingredients: 'cékla, burgonya, torma, almaecet, kókusztej',
    allergens: [],
  },
  {
    name: 'Zöldséges gombaleves',
    kcal: 180,
    price: 850,
    ingredients: 'csiperkegomba, sárgarépa, petrezselyemgyökér, zeller, kapor',
    allergens: ['celery'],
  },
];

const veganMains: Entry[] = [
  {
    name: 'Csicseriborsó-curry (barna rizzsel)',
    kcal: 560,
    price: 2190,
    ingredients: 'csicseriborsó, kókusztej, paradicsom, spenót, curry, barna rizs',
    allergens: [],
  },
  {
    name: 'Lencsefasírt (paradicsomos bulgurral)',
    kcal: 590,
    price: 2090,
    ingredients: 'vöröslencse, zabpehely, bulgur (búza), paradicsom, petrezselyem',
    allergens: ['gluten'],
  },
  {
    name: 'Babos chili (jázminrizzsel)',
    kcal: 610,
    price: 2090,
    ingredients: 'vörösbab, kukorica, paprika, paradicsom, chili, jázminrizs',
    allergens: [],
  },
  {
    name: 'Tofus zöldségragu (kölessel)',
    kcal: 520,
    price: 2190,
    ingredients: 'tofu (szójabab), cukkini, sárgarépa, paprika, köles, szójaszósz (búza)',
    allergens: ['gluten', 'soy'],
  },
  {
    name: 'Sült zöldségek (humusszal, pitával)',
    kcal: 640,
    price: 2290,
    ingredients: 'padlizsán, cukkini, paprika, csicseriborsó, tahini (szezámmag), pita (búzaliszt)',
    allergens: ['gluten', 'sesame'],
  },
  {
    name: 'Mogyorós pirított rizstészta',
    kcal: 680,
    price: 2190,
    ingredients: 'rizstészta, földimogyoró, brokkoli, sárgarépa, szójaszósz (szójabab, búza), chili',
    allergens: ['gluten', 'peanut', 'soy'],
  },
];

const desserts: Entry[] = [
  {
    name: 'Túrós rétes',
    kcal: 330,
    price: 790,
    ingredients: 'túró, búzaliszt, tojás, cukor, mazsola',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Almás pite',
    kcal: 380,
    price: 790,
    ingredients: 'alma, búzaliszt, vaj, cukor, fahéj',
    allergens: ['gluten', 'milk'],
  },
  {
    name: 'Csokoládés muffin',
    kcal: 420,
    price: 690,
    ingredients: 'búzaliszt, kakaó, cukor, tojás, vaj, tej',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Gyümölcsjoghurt',
    kcal: 180,
    price: 590,
    ingredients: 'joghurt (tej), eper, cukor',
    allergens: ['milk'],
  },
  {
    name: 'Somlói galuska',
    kcal: 470,
    price: 990,
    ingredients: 'piskóta (búzaliszt, tojás), dió, csokoládé, tejszín, mazsola',
    allergens: ['gluten', 'egg', 'milk', 'nuts'],
  },
  {
    name: 'Palacsinta (barackízzel)',
    kcal: 360,
    price: 790,
    ingredients: 'búzaliszt, tej, tojás, sárgabarack-íz',
    allergens: ['gluten', 'egg', 'milk'],
  },
];

const breakfasts: Entry[] = [
  {
    name: 'Zabkása (áfonyával)',
    kcal: 340,
    price: 990,
    ingredients: 'zabpehely, tej, áfonya, méz',
    allergens: ['gluten', 'milk'],
  },
  {
    name: 'Sonkás-sajtos melegszendvics',
    kcal: 450,
    price: 1190,
    ingredients: 'kenyér (búzaliszt), sertéssonka, trappista sajt, vaj',
    allergens: ['gluten', 'milk'],
  },
  {
    name: 'Rántotta (pirítóssal)',
    kcal: 410,
    price: 1090,
    ingredients: 'tojás, vaj, kenyér (búzaliszt), snidling',
    allergens: ['gluten', 'egg', 'milk'],
  },
  {
    name: 'Túrókrémes kifli',
    kcal: 380,
    price: 890,
    ingredients: 'kifli (búzaliszt), túró, tejföl, kapor',
    allergens: ['gluten', 'milk'],
  },
];

const colds: Entry[] = [
  {
    name: 'Franciasaláta',
    kcal: 360,
    price: 1190,
    ingredients: 'burgonya, sárgarépa, zöldborsó, csemegeuborka, majonéz (tojás, mustár)',
    allergens: ['egg', 'mustard'],
  },
  {
    name: 'Tonhalas tésztasaláta',
    kcal: 420,
    price: 1390,
    ingredients: 'tészta (durumbúzadara), tonhal, kukorica, majonéz (tojás, mustár)',
    allergens: ['gluten', 'egg', 'fish', 'mustard'],
  },
  {
    name: 'Görög saláta',
    kcal: 260,
    price: 1290,
    ingredients: 'paradicsom, uborka, lilahagyma, feta sajt, olívabogyó',
    allergens: ['milk'],
  },
];

const pickles: Entry[] = [
  {
    name: 'Csemegeuborka',
    kcal: 40,
    price: 390,
    ingredients: 'uborka, ecet, cukor, kapor, mustármag, kén-dioxid',
    allergens: ['mustard', 'sulfites'],
  },
  {
    name: 'Káposztasaláta',
    kcal: 70,
    price: 390,
    ingredients: 'fejes káposzta, ecet, cukor, só, kén-dioxid',
    allergens: ['sulfites'],
  },
  {
    name: 'Ecetes paprika',
    kcal: 35,
    price: 390,
    ingredients: 'paprika, ecet, cukor, só, kén-dioxid',
    allergens: ['sulfites'],
  },
];

const breads: Entry[] = [
  {
    name: 'Teljes kiőrlésű cipó',
    kcal: 270,
    price: 490,
    ingredients: 'teljes kiőrlésű búzaliszt, rozsliszt, élesztő, só',
    allergens: ['gluten'],
  },
  {
    name: 'Burgonyás cipó',
    kcal: 310,
    price: 490,
    ingredients: 'búzaliszt, burgonyapehely, tej, élesztő',
    allergens: ['gluten', 'milk'],
  },
];

const drinks: Entry[] = [
  { name: 'Házi limonádé', kcal: 120, price: 690, ingredients: 'víz, citrom, cukor, menta', allergens: [] },
  { name: 'Szénsavmentes ásványvíz', kcal: 0, price: 290, ingredients: 'természetes ásványvíz', allergens: [] },
  { name: 'Narancslé', kcal: 140, price: 590, ingredients: 'narancslé', allergens: [] },
];

/** Single dishes for custom days: their course, the code that marks them on every day, and how many each day offers. */
const singles: { course: CustomCourse; codePrefix: string; category: string; pool: Entry[]; count: number }[] = [
  { course: 'breakfast', codePrefix: 'R', category: 'Reggeli', pool: breakfasts, count: 2 },
  { course: 'soup', codePrefix: 'L', category: 'Levesek', pool: soups, count: 4 },
  { course: 'main', codePrefix: 'F', category: 'Főételek', pool: mains, count: 6 },
  { course: 'soup', codePrefix: 'VL', category: 'Vega & vegán', pool: veganSoups, count: 1 },
  { course: 'main', codePrefix: 'VF', category: 'Vega & vegán', pool: veganMains, count: 2 },
  { course: 'cold', codePrefix: 'H', category: 'Hidegkonyha', pool: colds, count: 2 },
  { course: 'pickle', codePrefix: 'S', category: 'Savanyúság', pool: pickles, count: 2 },
  { course: 'bread', codePrefix: 'C', category: 'Pékáru', pool: breads, count: 2 },
  { course: 'dessert', codePrefix: 'D', category: 'Desszertek', pool: desserts, count: 3 },
  { course: 'drink', codePrefix: 'I', category: 'Italok', pool: drinks, count: 2 },
];

const courseKinds: Record<CustomCourse, CourseKind> = {
  breakfast: 'side',
  soup: 'soup',
  main: 'main',
  cold: 'side',
  pickle: 'side',
  bread: 'side',
  dessert: 'dessert',
  drink: 'side',
};

/** Lunch sets: a soup and a main course. */
const lunchCodes = ['A', 'B', 'C', 'D'];
/** Whole-day sets. The app recognizes whole-day menus by these codes, so the demo uses the same ones. */
const fullDayCodes = [
  { code: 'Z10', menuName: 'Egész napos menü' },
  { code: 'Z11', menuName: 'Könnyű egész napos menü' },
];
const weekdays: Day[] = [1, 2, 3, 4, 5];
const weekendDays: Day[] = [6, 7];
/** The current week and the three after it, as Teletál has them online. */
const weekCount = 4;

/** The invented menus on `now`. */
export function demoMenus(now: Date): MenuWeek[] {
  const today = todayInBudapest(now);
  return Array.from({ length: weekCount }, (_, index) => {
    const week = isoWeek(addDays(today, index * 7));
    return { week, dishes: demoDishes(week) };
  });
}

/** One week's invented dishes. */
export function demoDishes(week: WeekKey): Dish[] {
  if (!mondayOfWeek(week)) throw new RangeError(`Invalid week ${week}`);
  const random = seededRandom(week);
  const dishes: Dish[] = [];
  for (const day of weekdays) {
    for (const code of lunchCodes) dishes.push(setMenu(day, code, `${code} menü`, [pick(random, soups), pick(random, mains)]));
    for (const { code, menuName } of fullDayCodes) dishes.push(fullDayMenu(random, day, code, menuName));
    for (const single of singles) {
      shuffled(random, single.pool)
        .slice(0, single.count)
        .forEach((entry, index) => dishes.push(singleDish(day, single, `${single.codePrefix}${index + 1}`, entry)));
    }
  }
  // Weekend meals arrive with Friday's delivery; only the whole-day sets have their own weekend lines.
  for (const day of weekendDays) {
    for (const { code, menuName } of fullDayCodes) dishes.push(fullDayMenu(random, day, code, menuName));
  }
  return dishes;
}

function singleDish(day: Day, single: (typeof singles)[number], code: string, entry: Entry): Dish {
  const { name, kcal, price } = entry;
  return {
    id: `${day}:${code}`,
    day,
    code,
    name,
    price,
    category: single.category,
    menuName: single.category,
    course: single.course,
    kcal,
    components: [course(entry, courseKinds[single.course])],
  };
}

function fullDayMenu(random: () => number, day: Day, code: string, menuName: string): Dish {
  const breakfast = pick(random, breakfasts);
  const [lunch, dinner] = shuffled(random, mains);
  return setMenu(day, code, menuName, [breakfast, pick(random, soups), lunch!, dinner!], ['side', 'soup', 'main', 'main']);
}

/** A set menu whose name lists its courses, separated by slashes as Teletál writes them. */
function setMenu(day: Day, code: string, menuName: string, courses: Entry[], kinds: CourseKind[] = ['soup', 'main']): Dish {
  const name = courses.map(entry => entry.name).join(' / ');
  // A set costs less than its dishes bought one by one.
  const price = Math.round((courses.reduce((sum, entry) => sum + entry.price, 0) * 0.85) / 100) * 100 - 10;
  return {
    id: `${day}:${code}`,
    day,
    code,
    name,
    price,
    category: 'Menük',
    menuName,
    course: null,
    kcal: courses.reduce((sum, entry) => sum + entry.kcal, 0),
    components: courses.map((entry, index) => course(entry, kinds[index])),
  };
}

function course({ name, kcal, ingredients, allergens }: Entry, kind: CourseKind | undefined): Course {
  return { name, kcal, kind, photo: null, allergens: inAllergenOrder(allergens), ingredients };
}

/** A random sequence that always starts the same for the same week. */
function seededRandom(week: WeekKey): () => number {
  let seed = [...week].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16_777_619) >>> 0, 2_166_136_261);
  return () => {
    const next = nextRandom(seed);
    seed = next.seed;
    return next.value;
  };
}

function pick<T>(random: () => number, items: T[]): T {
  return items[Math.floor(random() * items.length)]!;
}

function shuffled<T>(random: () => number, items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other]!, copy[index]!];
  }
  return copy;
}
