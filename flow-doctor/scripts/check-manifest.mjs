#!/usr/bin/env node
// Validates manifest.yml against the JSON schema bundled with the installed Forge CLI. `forge lint` does not do this check.
// Usage: node scripts/check-manifest.mjs        (needs the CLI installed globally: npm i -g @forge/cli@16.0.0)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
const root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/@forge/cli/node_modules';
const req = createRequire(root + '/x.js');
const Ajv = req('ajv'), addFormats = req('ajv-formats'), { parse } = req('yaml');
const ajv = new (Ajv.default ?? Ajv)({ allErrors: true, strict: false });
(addFormats.default ?? addFormats)(ajv);
ajv.addVocabulary(['defaultValue', 'fieldDescription', 'fieldTitle', 'shortClassName']);
const validate = ajv.compile(JSON.parse(readFileSync(`${root}/@forge/manifest/out/schema/manifest-schema.json`, 'utf8')));
const ok = validate(parse(readFileSync(new URL('../manifest.yml', import.meta.url), 'utf8')));
// The schema's oneOf branches add noise; report only the property-level errors.
for (const e of validate.errors ?? []) if (e.keyword === 'additionalProperties') console.log(`${e.instancePath || '/'} has an unknown property: ${e.params.additionalProperty}`);
console.log(ok ? 'manifest is valid' : 'manifest does not validate against this CLI schema');
process.exit(ok ? 0 : 1);
