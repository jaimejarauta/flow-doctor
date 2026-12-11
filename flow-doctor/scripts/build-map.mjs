// Bundles the Blocker map page (static/map/src) into static/map/dist, which the manifest serves. Run: npm run build. The output is committed.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const src = new URL('../static/map/src/', import.meta.url), dist = new URL('../static/map/dist/', import.meta.url);
mkdirSync(dist, { recursive: true });
await build({ entryPoints: [new URL('main.js', src).pathname], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: new URL('app.js', dist).pathname, legalComments: 'none' });
for (const f of ['index.html', 'map.css']) copyFileSync(new URL(f, src), new URL(f, dist));
// The bundle includes lodash, tslib and iframe-resizer (via @forge/bridge); the build strips comments, so ship their licence texts beside it.
const lic = (pkg, f) => `== ${pkg} ==\n${readFileSync(new URL(`../node_modules/${pkg}/${f}`, import.meta.url), 'utf8')}`;
// iframe-resizer 4.4.5 ships no licence file: the MIT text below is the standard one, with the copyright line from the package README (package.json: "license": "MIT").
const iframeResizer = `== iframe-resizer ==
Copyright (c) 2013-24 David J. Bradshaw

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
writeFileSync(new URL('THIRD_PARTY_NOTICES.txt', dist), `${lic('lodash', 'LICENSE')}\n\n${lic('tslib', 'LICENSE.txt')}\n\n${iframeResizer}\n`);
