// Serves the app on this computer, with the dishes' details from Teletál. With --live-reload it rebuilds the app and reloads
// the page when a file changes.
import { randomUUID } from 'node:crypto';
import { watch } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { answerDetails } from '../src/server/api.ts';
import { createDetailsReader } from '../src/server/details.ts';
import { buildSite } from './build.mjs';

const port = Number(process.env.TALVALOGATO_PORT ?? 4173);
const liveReload = process.argv.includes('--live-reload');
// The tests set both: they ask a site with invented dishes, and keep its pages out of the real ones.
const readDetails = createDetailsReader(process.env.TALVALOGATO_DETAILS_DIR ?? 'local/details', process.env.TALVALOGATO_TELETAL);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const clients = new Set();
let current;
let timer;
let building = false;
let rebuildQueued = false;

function scheduleBuild() {
  clearTimeout(timer);
  timer = setTimeout(rebuild, 75);
}

function sendRevision(client) {
  if (current) client.write(`data: ${current.revision}\n\n`);
}

async function rebuild() {
  if (building) {
    rebuildQueued = true;
    return;
  }
  building = true;
  do {
    rebuildQueued = false;
    try {
      const files = await buildSite({ details: true });
      current = { files, revision: randomUUID() };
      for (const client of clients) sendRevision(client);
      if (liveReload) console.log('Built Tálválogató (live reload)');
    } catch (error) {
      if (!liveReload) throw error;
      console.error('Build failed. Watching for changes.', error.message);
    }
  } while (rebuildQueued);
  building = false;
}

function withLiveReload(html, revision) {
  if (!liveReload) return html;
  const script = `<script>
  (() => {
    const updates = new EventSource('/__dev/reload');
    updates.onmessage = event => {
      if (event.data === ${JSON.stringify(revision)}) return;
      updates.close();
      location.reload();
    };
  })();
</script>`;
  return html.includes('</body>') ? html.replace('</body>', `${script}\n</body>`) : html + script;
}

const server = createServer(async (incoming, outgoing) => {
  outgoing.setHeader('X-Content-Type-Options', 'nosniff');
  // Teletál's photos load without saying which page shows them.
  outgoing.setHeader('Referrer-Policy', 'no-referrer');
  const { pathname, searchParams } = new URL(incoming.url, 'http://127.0.0.1');
  if (pathname === '/__dev/reload' && incoming.method === 'GET') {
    outgoing.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    outgoing.write('retry: 500\n\n');
    clients.add(outgoing);
    outgoing.on('close', () => clients.delete(outgoing));
    sendRevision(outgoing);
    return;
  }

  if (pathname === '/api/details') {
    const { status, body } = await answerDetails(searchParams, incoming.headers, readDetails);
    outgoing.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    outgoing.end(JSON.stringify(body));
    return;
  }

  const build = current;
  if (!build) {
    outgoing.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    outgoing.end(withLiveReload('<!doctype html><title>Tálválogató</title><p>Waiting for a successful build…</p>', null));
    return;
  }

  const path = pathname === '/' ? '/index.html' : pathname;
  const data = build.files.get(path);
  if (!data) return void outgoing.writeHead(404).end();
  outgoing.writeHead(200, { 'Content-Type': contentTypes[extname(path)], 'Cache-Control': 'no-store' });
  outgoing.end(path === '/index.html' ? withLiveReload(data.toString(), build.revision) : data);
});

server.on('error', error => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${port} is in use. Is Tálválogató already running? TALVALOGATO_PORT sets another port.`);
  process.exit(1);
});
if (!liveReload) await rebuild();
server.listen(port, '127.0.0.1', () => {
  console.log(`Tálválogató: http://127.0.0.1:${port}`);
  if (!liveReload) return;
  for (const directory of ['src', 'public']) {
    watch(new URL(`../${directory}/`, import.meta.url), { recursive: true }, scheduleBuild);
  }
  void rebuild();
});
