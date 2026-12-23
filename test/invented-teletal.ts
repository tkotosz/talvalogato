import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inventedDishes } from './invented-dishes.ts';
import { allergenNames } from '../src/core/allergens.ts';
import type { Course, Dish } from '../src/core/types.ts';

function courseSection(course: Course, index: number, photo: boolean): string {
  const row = (label: string, value: string) =>
    `<div><span uk-icon="icon: tag"></span><span><strong>${label}</strong></span><span>${value}</span></div>`;
  const allergens = course.allergens?.map(allergen => allergenNames[allergen]).join(', ') || '-';
  return `<section><h2>Hétfő: (${index + 1}) ${course.kind === 'soup' ? 'leves' : 'foetel'}</h2>
    <h1 class="uk-article-title">${course.name}</h1>
    ${photo ? `<img src="/etel_kepek/invented-${index}.jpg">` : ''}
    <span class="en_adag">${course.kcal} kcal</span>
    <div>${row('Összetevők:', course.ingredients ?? '')}${row('Allergének:', allergens)}</div></section>`;
}

/** The page of an invented dish, in the layout of Teletál's dish pages. Only its first course has a photo. */
export function inventedDishPage(dish: Dish): string {
  const courses = dish.components!.map((course, index) => courseSection(course, index, index === 0));
  return `<h1 class="uk-article-title uk-background-secondary">${dish.menuName}</h1>${courses.join('')}`;
}

export interface InventedTeletal {
  url: string;
  /** The requested dishes as `week/day:code`, in order. */
  requests: string[];
  /** The most requests that were open at the same time. */
  mostAtOnce: number;
  /** Codes whose requests fail. */
  failing: Set<string>;
  /** While set, answers wait for this promise. */
  hold: Promise<void> | null;
  close(): void;
}

/** A site on this computer that answers Teletál's dish page requests with invented dishes. */
export async function startInventedTeletal(): Promise<InventedTeletal> {
  let open = 0;
  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url!, 'http://127.0.0.1');
    const week = `${searchParams.get('ev')}-W${searchParams.get('het')?.padStart(2, '0')}`;
    const id = `${searchParams.get('nap')}:${searchParams.get('kod')}`;
    site.requests.push(`${week}/${id}`);
    site.mostAtOnce = Math.max(site.mostAtOnce, ++open);
    await site.hold;
    open--;
    if (pathname !== '/ajax/kodinfo' || site.failing.has(searchParams.get('kod')!)) return void response.writeHead(500).end();
    const dish = inventedDishes(week).find(item => item.id === id);
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(dish ? inventedDishPage(dish) : '<p>?</p>');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const site: InventedTeletal = {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests: [],
    mostAtOnce: 0,
    failing: new Set(),
    hold: null,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
  return site;
}
