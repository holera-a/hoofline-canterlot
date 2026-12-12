// Copies the recorded ("licensed") soundtrack into public/licensed/ under the names the game expects.
// Usage: npm run licensed -- "<folder with the extracted mp3 files>"
// A file is recognised by the label at the end of its name: "..._HOUSE.mp3", "..._FIGHT3.mp3", "..._BOSS1.mp3",
// "..._HOUSELate.mp3", "..._ENDING.mp3" (any case, any prefix). The mp3 files are never committed (see .gitignore).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CUES = ['house', 'houseLate', 'boss1', 'ending', ...Array.from({ length: 8 }, (_, i) => `fight${i + 1}`)];
const source = process.argv[2];
if (!source || !existsSync(source)) {
  console.error('Usage: npm run licensed -- "<folder with the extracted mp3 files>"');
  process.exit(1);
}
const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'licensed');
mkdirSync(target, { recursive: true });

const files = readdirSync(resolve(source)).filter((f) => f.toLowerCase().endsWith('.mp3'));
let copied = 0;
for (const cue of CUES) {
  const match = files.find((f) => f.toLowerCase().replace(/\.mp3$/, '').endsWith(`_${cue.toLowerCase()}`));
  if (!match) {
    console.warn(`missing: ${cue}`);
    continue;
  }
  copyFileSync(join(resolve(source), match), join(target, `${cue}.mp3`));
  console.log(`${cue.padEnd(10)} <- ${match}`);
  copied++;
}
console.log(`${copied}/${CUES.length} tracks installed into public/licensed/`);
