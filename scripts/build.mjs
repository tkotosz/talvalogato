import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { build } from 'esbuild';

// The label under the logo. Deploys set TALVALOGATO_VERSION (the release tag, or main and the commit for a preview);
// a local build shows the current branch and commit.
function versionLabel() {
  if (process.env.TALVALOGATO_VERSION) return process.env.TALVALOGATO_VERSION;
  try {
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return `${git('rev-parse', '--abbrev-ref', 'HEAD')} · ${git('rev-parse', '--short', 'HEAD')}`;
  } catch {
    return 'local';
  }
}

/**
 * Builds the app: the files of the site by path. With `details` the app asks its server for the dishes' details; without it,
 * it runs as static files.
 */
export async function buildSite({ details = false } = {}) {
  const files = new Map();
  const client = await build({
    entryPoints: { app: 'src/web/main.tsx' },
    bundle: true,
    write: false,
    metafile: true,
    outdir: 'assets',
    entryNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    // The spreadsheet reader becomes a file of its own, loaded when the user opens a menu.
    format: 'esm',
    splitting: true,
    minify: true,
    charset: 'utf8',
    jsx: 'automatic',
    target: ['safari16.4', 'chrome110'],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      TALVALOGATO_VERSION: JSON.stringify(versionLabel()),
      TALVALOGATO_DETAILS: String(details),
    },
  });
  for (const file of client.outputFiles) files.set(`/assets/${basename(file.path)}`, Buffer.from(file.contents));

  const [entry, { cssBundle }] = Object.entries(client.metafile.outputs).find(
    ([, output]) => output.entryPoint === 'src/web/main.tsx',
  );
  const script = `/${entry}`;
  const style = `/${cssBundle}`;
  // Offline use needs every part but the spreadsheet reader.
  const chunks = [...files.keys()].filter(path => path !== script && path !== style && !path.includes('/workbook-'));

  for (const name of await readdir('public')) {
    if (name !== 'index.html' && name !== 'sw.js') files.set(`/${name}`, await readFile(`public/${name}`));
  }
  const index = (await readFile('public/index.html', 'utf8')).replace('%SCRIPT%', script).replace('%STYLE%', style);
  files.set('/index.html', Buffer.from(index));

  const hash = createHash('sha256');
  for (const [path, data] of files) hash.update(path).update(data);
  const placeholders = [...files.keys()].filter(path => path.startsWith('/meal-placeholder-'));
  const shell = ['/', script, ...chunks, style, '/manifest.webmanifest', '/icon-192.png', ...placeholders];
  const serviceWorker = (await readFile('public/sw.js', 'utf8'))
    .replace("'VERSION'", JSON.stringify(`talvalogato-${hash.digest('hex').slice(0, 12)}`))
    .replace("['SHELL']", JSON.stringify(shell));
  files.set('/sw.js', Buffer.from(serviceWorker));
  return files;
}

if (import.meta.main) {
  const output = new URL('../pages-dist/', import.meta.url);
  const files = await buildSite();
  await rm(output, { recursive: true, force: true });
  await mkdir(new URL('assets/', output), { recursive: true });
  for (const [path, data] of files) await writeFile(new URL(path.slice(1), output), data);
  await cp('cloudflare/pages', output, { recursive: true });
  console.log('Built Tálválogató in pages-dist');
}
