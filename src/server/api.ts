import type { IncomingHttpHeaders } from 'node:http';
import type { DishDetails } from '../core/types.ts';
import { dishKey, type DishKey } from './details.ts';

export interface ApiAnswer {
  status: number;
  body: DishDetails | { error: string };
}

/**
 * Answers `/api/details?week=…&day=…&code=…`. Only the app's own page may ask: another site open in the same browser could
 * otherwise send requests to Teletál through this server.
 */
export async function answerDetails(
  params: URLSearchParams,
  headers: IncomingHttpHeaders,
  readDetails: (key: DishKey) => Promise<DishDetails>,
): Promise<ApiAnswer> {
  const host = headers.host?.replace(/:\d+$/, '');
  const site = headers['sec-fetch-site'];
  if ((host !== '127.0.0.1' && host !== 'localhost') || (site !== undefined && site !== 'same-origin')) {
    return { status: 403, body: { error: 'Only the app itself may ask for details.' } };
  }
  const key = dishKey(params);
  if (!key) return { status: 400, body: { error: 'The week, day or code is not valid.' } };
  try {
    return { status: 200, body: await readDetails(key) };
  } catch (error) {
    console.error(`${key.week} ${key.day}:${key.code}: ${(error as Error).message}`);
    return { status: 502, body: { error: 'Teletál did not answer.' } };
  }
}
