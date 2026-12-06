// Bundles the Blocker map page (static/map/src) into static/map/dist, which the manifest serves. Run: npm run build. The output is committed.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const src = new URL('../static/map/src/', import.meta.url), dist = new URL('../static/map/dist/', import.meta.url);
mkdirSync(dist, { recursive: true });
await build({ entryPoints: [new URL('main.js', src).pathname], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: new URL('app.js', dist).pathname, legalComments: 'none' });
for (const f of ['index.html', 'map.css']) copyFileSync(new URL(f, src), new URL(f, dist));
// The bundle includes lodash and tslib; the build strips comments, so ship their licence texts beside it.
const lic = (pkg, f) => `== ${pkg} ==\n${readFileSync(new URL(`../node_modules/${pkg}/${f}`, import.meta.url), 'utf8')}`;
writeFileSync(new URL('THIRD_PARTY_NOTICES.txt', dist), `${lic('lodash', 'LICENSE')}\n\n${lic('tslib', 'LICENSE.txt')}\n`);
