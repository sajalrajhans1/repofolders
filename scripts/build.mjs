// Builds browser-specific copies of the extension into dist/.
//
//   node scripts/build.mjs
//
// dist/chrome  → Chrome, Edge, Brave, Arc, Opera, Vivaldi (same as the repo root)
// dist/firefox → Firefox 128+ (background script instead of a service worker,
//                plus the add-on ID Firefox needs for storage.sync)
//
// No dependencies: Node 18+ only.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const SHIP = ['icons', 'src', 'LICENSE', 'README.md', 'PRIVACY.md'];
const GECKO_ID = 'repofolders@sajalrajhans1';

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

function build(name, mf) {
  const out = join(dist, name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const item of SHIP) cpSync(join(root, item), join(out, item), { recursive: true });
  writeFileSync(join(out, 'manifest.json'), JSON.stringify(mf, null, 2) + '\n');
  console.log(`built dist/${name}  (v${mf.version})`);
}

build('chrome', manifest);

const firefox = structuredClone(manifest);
firefox.background = { scripts: [manifest.background.service_worker] };
firefox.browser_specific_settings = {
  gecko: {
    id: GECKO_ID,
    strict_min_version: '128.0',
    data_collection_permissions: { required: ['none'] },
  },
};
for (const war of firefox.web_accessible_resources) delete war.use_dynamic_url;
build('firefox', firefox);
