import assert from 'node:assert/strict';
import test from 'node:test';
import { readDishPage, teletal } from '../src/details/dish-page.ts';

test('menu photos stay with their own courses when a course has no photo', () => {
  const page = `
    <h1 class="uk-article-title uk-background-secondary">Menü</h1>
    <h2>Hétfő: Q (1) leves</h2>
    <h1 class="uk-article-title">Leves</h1>
    <div><img src="/icons/badge.png"><img srcset="/etel_kepek/soup-small.jpg 200w, /etel_kepek/soup.jpg 640w"></div>
    <span class="en_adag">240 kcal</span>
    <h2>Hétfő: Q (2) főétel</h2>
    <h1 class="uk-article-title">Főétel</h1>
    <div><img srcset="https://images.example/main.jpg 640w"></div>
    <span class="en_adag">410 kcal</span>
    <h2>Hétfő: Q (3) desszert</h2>
    <h1 class="uk-article-title">Desszert</h1>
    <img src="/etel_kepek/dessert.jpg">
    <span class="en_adag">0 kcal</span>
  `;

  const menu = readDishPage('1:Q', page, () => {});
  assert.ok(menu?.components);
  assert.equal(menu.kcal, 650);
  assert.equal(menu.components[2].kcal, 0);
  assert.deepEqual(
    menu.components.map(({ kind, photo }) => [kind, photo]),
    [
      ['soup', `${teletal}/etel_kepek/soup.jpg`],
      ['main', null],
      ['dessert', `${teletal}/etel_kepek/dessert.jpg`],
    ],
  );
  assert.equal(menu.photo, menu.components[0].photo);
});

/** One part of a course, such as a pasta or its cheese: its ingredient list and allergen list. Null leaves that row out. */
type Part = [ingredients: string | null, allergens: string | null];

/** A detail page course in Teletál's layout, with a net weight, an ingredient list and an allergen list for each part. */
function detailCourse(index: number, name: string, kcal: number, ...parts: Part[]) {
  const row = (label: string, value: string) =>
    `<div class="uk-text-small uk-margin"><span uk-icon="icon: tag"></span><span><strong>${label}</strong></span><span>${value}</span></div>`;
  const rows = parts.map(
    ([ingredients, allergens], part) =>
      (part ? `<div class="uk-grid-small uk-text-bold"><div class="uk-width-expand">Feltét</div></div>` : '') +
      row('Nettó súly:', '100 g') +
      (ingredients === null ? '' : row('Összetevők:', ingredients)) +
      (allergens === null ? '' : row('Allergének:', allergens)),
  );
  return `<section><div class="uk-container"><h2>48.hét Hétfő: Q (${index}) foetel</h2>
    <h1 class="uk-article-title">${name}</h1>
    <div class="uk-grid"><div><span class="en_adag">1 adagban</span><span class="en_adag">${kcal} kcal</span></div>
      <div>${rows.join('')}</div>
    </div></div></section>`;
}

const detailPage = (...courses: string[]) =>
  `<h1 class="uk-article-title uk-background-secondary">Q menü</h1>${courses.join('')}`;

test('course allergens join the allergen list and the bold ingredients, and anything unclear leaves them unknown', () => {
  const page = detailPage(
    detailCourse(1, 'Zöldségleves', 200, [
      'víz, sárgarépa, <strong>zeller</strong>, tészta (<strong>búzaliszt</strong>, <strong>tojás</strong>)',
      'Zeller, Glutén',
    ]),
    detailCourse(2, 'Párolt rizs', 300, ['rizs, víz, só', '-']),
    detailCourse(3, 'Csodasaláta', 150, ['saláta, <strong>tej</strong>', 'Tej, Csodabogyó']),
    detailCourse(4, 'Titkos szósz', 100, ['paradicsom, <strong>rejtélyes adalék</strong>', 'Mustár']),
    detailCourse(5, 'Savanyú káposzta', 50, ['káposzta, ecet, <strong>kén- dioxid</strong>', 'Kén-dioxid']),
    detailCourse(6, 'Kenyér', 250, [null, 'Glutén']),
    detailCourse(7, 'Túrós tészta', 400, ['tészta, <strong>tehéntej</strong>', 'Tej/Laktóz']),
  );
  const warnings: string[] = [];
  const menu = readDishPage('1:Q', page, message => warnings.push(message));
  assert.equal(menu?.kcal, 1450);
  assert.deepEqual(
    menu?.components?.map(({ allergens }) => allergens),
    [['gluten', 'egg', 'celery'], [], null, null, ['sulfites'], ['gluten'], ['milk']],
  );
  assert.deepEqual(
    menu?.components?.map(({ ingredients }) => ingredients),
    [
      'víz, sárgarépa, zeller, tészta (búzaliszt, tojás)',
      'rizs, víz, só',
      'saláta, tej',
      'paradicsom, rejtélyes adalék',
      'káposzta, ecet, kén- dioxid',
      null,
      'tészta, tehéntej',
    ],
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0]!, /1:Q.*Csodabogyó, rejtélyes adalék/);
});

test('a course in parts joins their allergens, and a part without an allergen list leaves its course unknown', () => {
  const page = detailPage(
    detailCourse(
      1,
      'Spagetti sajttal',
      700,
      ['spagetti (<strong>búzaliszt</strong>)', 'Glutén'],
      ['(<strong>tej</strong>, oltóenzim)', 'Tej'],
    ),
    detailCourse(2, 'Csirke szósszal', 600, ['csirke', '-'], ['szósz (<strong>mustár</strong>)', null]),
  );
  const menu = readDishPage('1:Q', page, () => {});
  assert.deepEqual(
    menu?.components?.map(({ allergens }) => allergens),
    [['gluten', 'milk'], null],
  );
  assert.equal(menu?.components?.[0]?.ingredients, 'spagetti (búzaliszt); (tej, oltóenzim)');
});

test('an allergen row outside every course leaves the whole page unknown', () => {
  const stray = '<div><span><strong>Allergének:</strong></span><span>Glutén</span></div>';
  const page = stray + detailPage(detailCourse(1, 'Leves', 200, ['víz, <strong>zeller</strong>', 'Zeller']));
  const menu = readDishPage('1:Q', page, () => {});
  assert.equal(menu?.kcal, 200);
  assert.deepEqual(
    menu?.components?.map(({ allergens }) => allergens),
    [null],
  );
});
