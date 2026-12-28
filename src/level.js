// Everything that adapts to the player: puzzle rating, opponent strength and review dates.

// Puzzles. Ratings are on the Lichess puzzle scale.
export const newTactics = { rating: 600, solved: 0, missed: 0, seen: [] };

// Moves fast while every answer goes the same way, and settles once there are both solves and misses.
function stepSize({ solved, missed }) {
  const mixed = Math.min(solved, missed);
  return mixed < 1 ? 200 : mixed < 3 ? 100 : mixed < 8 ? 50 : 25;
}

export function ratePuzzle(tactics, puzzle, solved) {
  const expected = 1 / (1 + 10 ** ((puzzle.rating - tactics.rating) / 400));
  const rating = tactics.rating + stepSize(tactics) * ((solved ? 1 : 0) - expected);
  return {
    rating: Math.round(Math.min(2400, Math.max(400, rating))),
    solved: tactics.solved + (solved ? 1 : 0),
    missed: tactics.missed + (solved ? 0 : 1),
    seen: [...tactics.seen.filter((id) => id !== puzzle.id), puzzle.id],
  };
}

// Aims a little below the player's rating, so about two in three are solved.
// Picks among the closest unseen puzzles. When none are left, the oldest seen ones return.
export function pickPuzzle(tactics, puzzles, random = Math.random) {
  const seen = new Set(tactics.seen);
  let pool = puzzles.filter((p) => !seen.has(p.id));
  if (!pool.length) {
    const oldest = new Set(tactics.seen.slice(0, Math.ceil(puzzles.length / 2)));
    pool = puzzles.filter((p) => oldest.has(p.id));
  }
  const target = tactics.rating - 100;
  const near = pool.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 12);
  return near[Math.floor(random() * near.length)];
}

// Opponent. Each entry is how far its moves may stray from the best one, in centipawns.
export const STRENGTHS = [350, 280, 220, 160, 110, 75, 45, 20, 0];
export const FIRST_STRENGTH = 2;
const MAX_HELP = 3;

// strength is the player's level, and opponent is the level they chose to play.
// Beating a weaker opponent or losing to a stronger one is expected, so the level stays.
// It also stays after a win with a lot of help. One bad game lowers it by a single step.
export function nextStrength(strength, opponent, result, helps) {
  if (result === 'win' && helps <= MAX_HELP) return Math.min(STRENGTHS.length - 1, Math.max(strength, opponent + 1));
  if (result === 'loss' && opponent <= strength) return Math.max(0, strength - 1);
  return strength;
}

// Mistakes. Each success moves a position to the next gap. After the last one it is learned.
const GAPS = [1, 3, 7, 21];

export function inDays(days, now) {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date.getTime();
}

// Two games can reach the same position with different move counters.
const samePosition = (a, b) => a.split(' ', 4).join() === b.split(' ', 4).join();

export const addMistake = (list, mistake, now) => [
  ...list.filter((m) => !samePosition(m.fen, mistake.fen)),
  { ...mistake, stage: 0, due: inDays(GAPS[0], now) },
];

export const dueMistakes = (list, now) => list.filter((m) => m.due <= now);

export function reviewMistake(list, mistake, solved, now) {
  const early = mistake.due > now;
  if (solved && early) return list; // Practising ahead of time does not count as remembering.
  const stage = solved ? mistake.stage + 1 : 0;
  const rest = list.filter((m) => m !== mistake);
  return stage === GAPS.length ? rest : [...rest, { ...mistake, stage, due: inDays(GAPS[stage], now) }];
}
