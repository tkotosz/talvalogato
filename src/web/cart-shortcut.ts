import type { CartLine, Plan } from '../core/types.ts';

type Line = [day: number, code: string, quantity: number];
interface CartProgress {
  id: string;
  address: string;
  targets: Record<string, number>;
}

/** The cart link's data format. Raise it when the bookmark must change, and the bookmark's `supportedVersion` with it. */
export const cartLinkVersion = 2;
/** The most portions of a line that version 1 bookmarks accept. Links within it stay version 1, so those keep working. */
const version1Portions = 3;
export const cartLinkFragment = '#talvalogato=';
/** The most distinct day and code pairs one cart link may carry. */
export const maxCartLines = 60;

// Runs as a bookmark on teletal.hu, so it must stay self-contained: the app serializes it with toString().
export async function importOnTeletal(): Promise<void> {
  const origin = 'https://www.teletal.hu';
  const storageKey = 'talvalogato.cart-import';
  const fragment = '#talvalogato=';
  const supportedVersion = 2;
  const lineLimit = 60;
  // Well above what a plan adds up to: Friday's portions of a dish and the weekend's are one line.
  const portionLimit = 99;
  if (location.origin !== origin || !location.hash.startsWith(fragment)) {
    alert('Nyisd meg a heti étlapot a Tálválogatóból, és ott használd ezt a könyvjelzőt.');
    return;
  }

  class CartError extends Error {}
  try {
    // The link carries base64url-encoded JSON.
    const encoded = location.hash.slice(fragment.length).replace(/-/g, '+').replace(/_/g, '/');
    const { v, id, year, week, lines } = JSON.parse(atob(encoded)) as Record<string, unknown>;
    if (typeof v !== 'number' || v > supportedVersion) {
      throw new CartError('Ez a könyvjelző régebbi a Tálválogatónál. Mentsd el újra a kosárkönyvjelzőt a Tálválogatóból.');
    }
    const form = document.getElementById('etlap_form');
    const validLine = (line: unknown): line is Line =>
      Array.isArray(line) &&
      line.length === 3 &&
      Number.isInteger(line[0]) &&
      line[0] >= 1 &&
      line[0] <= 7 &&
      /^[A-Z0-9][A-Z0-9-]{0,15}$/.test(line[1]) &&
      Number.isInteger(line[2]) &&
      line[2] >= 1 &&
      line[2] <= portionLimit;
    if (
      typeof id !== 'string' ||
      typeof year !== 'string' ||
      typeof week !== 'string' ||
      !/^[a-f0-9-]{36}$/i.test(id) ||
      !/^20\d{2}$/.test(year) ||
      !/^\d{1,2}$/.test(week) ||
      !Array.isArray(lines) ||
      !lines.length ||
      lines.length > lineLimit ||
      !lines.every(validLine) ||
      form?.getAttribute('ev') !== year ||
      form?.getAttribute('het') !== week ||
      new Set(lines.map(([day, code]) => day + ':' + code)).size !== lines.length
    ) {
      throw new CartError('A kiválasztott hét vagy étellista érvénytelen. Nyisd meg újra az étlapot a Tálválogatóból.');
    }

    const address = (document.getElementById('select-address') as HTMLSelectElement | null)?.value || '-1';
    if (!/^-?\d+$/.test(address)) throw new CartError('Előbb válassz szállítási címet a Teletálon.');
    const goToCart = () => {
      history.replaceState(null, '', location.pathname + location.search);
      location.assign('/kosar');
    };
    const getCart = async () => {
      const response = await fetch('/kosar', { cache: 'no-store', signal: AbortSignal.timeout?.(12_000) });
      if (!response.ok) throw new CartError('Nem sikerült betölteni a Teletál-kosarat.');
      const cart = new DOMParser().parseFromString(await response.text(), 'text/html');
      const quantities: Record<string, number> = {};
      for (const input of cart.querySelectorAll<HTMLInputElement>('#kosar_form input.kosar-input[data]')) {
        const [itemYear, itemWeek, itemAddress, code, day] = input.getAttribute('data')!.split('_');
        if (itemYear === year && itemWeek === week && itemAddress === address) {
          quantities[day + ':' + code] = Number(input.value);
        }
      }
      return quantities;
    };

    const current = await getCart();
    // When this link was already sent and the cart still holds what it added, running it again adds nothing.
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null') as CartProgress | null;
    const previous = saved?.id === id && saved.address === address ? saved : null;
    const alreadyAdded = (day: number, code: string) => {
      const target = previous?.targets[day + ':' + code];
      return target !== undefined && current[day + ':' + code] === target;
    };
    if (previous && lines.every(([day, code]) => alreadyAdded(day, code))) {
      return goToCart();
    }

    const days = ['', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];
    const items = lines.map(([day, code, quantity]) => `${days[day]} ${code} × ${quantity}`);
    if (
      !confirm(
        `Hozzáadod ezeket az adagokat a Teletál-kosaradhoz?\n\n${items.join('\n')}\n\nRendelés előtt még ellenőrizheted a kosár tartalmát.`,
      )
    )
      return;

    // Teletál stores absolute quantities, so each line's target is what the cart holds now plus the plan's portions.
    const targets = Object.fromEntries(
      lines.map(([day, code, quantity]) => [day + ':' + code, (current[day + ':' + code] || 0) + quantity]),
    );
    localStorage.setItem(storageKey, JSON.stringify({ id, address, targets }));
    const changes: Record<string, Record<number, string>> = {};
    for (const [day, code] of lines) (changes[code] ??= {})[day] = String(targets[day + ':' + code]);
    if (Object.keys(changes).length) {
      const response = await fetch('/ajax/adagmentes_all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ adagok: { [address]: { [year]: { [week]: changes } } } }),
        signal: AbortSignal.timeout?.(12_000),
      });
      if (!response.ok) throw new CartError('A Teletál nem tudta frissíteni a kosarat. Próbáld újra a könyvjelzővel.');
    }

    const updated = await getCart();
    const missing = Object.keys(targets).filter(key => updated[key] !== targets[key]);
    if (missing.length) {
      alert(`A Teletál nem igazolta vissza ezeket a tételeket (${missing.join(', ')}). Ellenőrizd a kosaradat.`);
    }
    goToCart();
  } catch (error) {
    alert(
      error instanceof CartError
        ? error.message
        : 'Nem sikerült hozzáadni a kiválasztott ételeket. Ellenőrizd a Teletál-kosaradat, majd próbáld újra.',
    );
  }
}

export const shortcutUrl = () => `javascript:${encodeURIComponent(`(${importOnTeletal.toString()})()`)}`;

/** The Teletál menu page of the plan's week, with the cart lines for the bookmark in the fragment. */
export function teletalWeekUrl(plan: Pick<Plan, 'id' | 'week'>, lines: CartLine[]): string {
  const [year, weekNumber] = plan.week.split('-W');
  const week = String(Number(weekNumber));
  const payload = {
    v: lines.some(({ quantity }) => quantity > version1Portions) ? cartLinkVersion : 1,
    id: plan.id,
    year,
    week,
    lines: lines.map(({ day, code, quantity }) => [day, code, quantity]),
  };
  // The payload is ASCII only (an ID, digits and menu codes), so btoa can encode it directly.
  const encoded = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `https://www.teletal.hu/etlap/${week}${cartLinkFragment}${encoded}`;
}
