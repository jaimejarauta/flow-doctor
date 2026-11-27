// Offline manifest check against the schema bundled with an installed Forge CLI.
// usage: node scripts/validate-manifest.mjs   (needs `npm i -g @forge/cli --prefix ~/.npm-forge`, plus ajv from the CLI)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
const root = `${homedir()}/.npm-forge/lib/node_modules/@forge/cli/node_modules/`;
const req = createRequire(root);
const Ajv = req('ajv'); const yaml = req('yaml'); const schema = JSON.parse(readFileSync(root + '@forge/manifest/out/schema/manifest-schema.json', 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
const ok = ajv.validate(schema, yaml.parse(readFileSync('manifest.yml', 'utf8')));
console.log(ok ? 'manifest valid' : JSON.stringify(ajv.errors?.slice(0, 15), null, 1));
process.exit(ok ? 0 : 1);
