// ASHBANNER hand-in program. The grader runs this file twice with Node 22
// in a bare container: it stages the playable game and its screenshots
// into the output directory, then asks the kit library to describe them
// as dossier.json. MAKEFUN_OUTPUT_DIR stands in for /output locally.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function stageTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outDir, name);
  if (!existsSync(from)) throw new Error('missing ' + name + '/ next to main.ts');
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

mkdirSync(outDir, { recursive: true });
stageTree('game');
stageTree('screenshots');

const dossier = buildDossier(outDir, { text_max_bytes: 163840 });
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log('ASHBANNER staged to ' + outDir + ' (dossier ' + dossier.length + ' bytes)');
