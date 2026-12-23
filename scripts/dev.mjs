import { randomUUID } from 'node:crypto';
import { watch } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { buildSite } from './build.mjs';

const port = Number(process.env.TALVALOGATO_PORT ?? 4173);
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
      const files = await buildSite();
      current = { files, revision: randomUUID() };
      for (const client of clients) sendRevision(client);
      console.log('Built Tálválogató (live reload)');
    } catch (error) {
      console.error('Build failed. Watching for changes.', error.message);
    }
  } while (rebuildQueued);
  building = false;
}

function withLiveReload(html, revision) {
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

const server = createServer((incoming, outgoing) => {
  const { pathname } = new URL(incoming.url, 'http://127.0.0.1');
  if (pathname === '/__dev/reload' && incoming.method === 'GET') {
    outgoing.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    outgoing.write('retry: 500\n\n');
    clients.add(outgoing);
    outgoing.on('close', () => clients.delete(outgoing));
    sendRevision(outgoing);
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

server.listen(port, '127.0.0.1', () => {
  for (const directory of ['src', 'public']) {
    watch(new URL(`../${directory}/`, import.meta.url), { recursive: true }, scheduleBuild);
  }
  console.log(`Local preview http://127.0.0.1:${server.address().port}`);
  void rebuild();
});
