// Picks London puzzles from the Lichess database and writes src/puzzles.json.
//   curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst
//   zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-puzzles.mjs
import { createInterface } from 'node:readline';
import { writeFile } from 'node:fs/promises';
import { themes } from '../src/themes.js';

const BAND = 100, PER_BAND = 60, MIN_RATING = 400, MAX_RATING = 2400;
const names = Object.keys(themes);
const count = { read: 0, london: 0, usable: 0 };
const bands = new Map();
let columns;

for await (const line of createInterface({ input: process.stdin })) {
  const row = line.split(',');
  if (!columns) {
    columns = Object.fromEntries(row.map((name, i) => [name, i]));
    continue;
  }
  count.read++;
  const get = (name) => row[columns[name]];
  if (!/(^|_| )London_System/.test(get('OpeningTags'))) continue;
  count.london++;
  const tags = get('Themes').split(' ');
  const theme = names.find((n) => tags.includes(n));
  const rating = Number(get('Rating'));
  // The opponent moves first, so Black to move means the player has White.
  if (get('FEN').split(' ')[1] !== 'b' || !theme || tags.includes('underPromotion')) continue;
  if (Number(get('Popularity')) < 80 || Number(get('RatingDeviation')) > 100 || Number(get('NbPlays')) < 100) continue;
  if (rating < MIN_RATING || rating >= MAX_RATING) continue;
  count.usable++;
  const band = Math.floor(rating / BAND);
  if (!bands.has(band)) bands.set(band, new Map());
  const byTheme = bands.get(band);
  if (!byTheme.has(theme)) byTheme.set(theme, []);
  byTheme.get(theme).push({ id: get('PuzzleId'), fen: get('FEN'), moves: get('Moves'), rating, theme, plays: Number(get('NbPlays')) });
}

// Take turns between themes, most played first, so easy bands are not all mate in one.
const picked = [];
for (const [band, byTheme] of [...bands].sort((a, b) => a[0] - b[0])) {
  const piles = [...byTheme.values()].map((pile) => pile.sort((a, b) => b.plays - a.plays || (a.id < b.id ? -1 : 1)));
  const chosen = [];
  for (let i = 0; chosen.length < PER_BAND && piles.some((p) => p[i]); i++)
    for (const pile of piles) if (pile[i] && chosen.length < PER_BAND) chosen.push(pile[i]);
  console.log(`${band * BAND}: ${chosen.length} of ${piles.flat().length}`);
  picked.push(...chosen);
}
await writeFile('src/puzzles.json', `[\n${picked.map(({ plays, ...p }) => JSON.stringify(p)).join(',\n')}\n]\n`);
console.log(count, `picked ${picked.length}`);
