// Today's plan: a short list of steps made from saved progress. No page code here.
// step: { kind, status: 'todo' | 'done' | 'skipped', result, ...where you are inside it }
import { Chess } from 'chess.js';
import { lessons } from './lessons.js';
import { dueMistakes, inDays, newTactics, pickPuzzle } from './level.js';
import puzzles from './puzzles.json' with { type: 'json' };

const EXERCISES = 4; // Due mistakes and puzzles share this many places, so a day with many mistakes does not grow.
const MAX_MISTAKES = 3;

export const lessonStep = (id, stage = 'guided') => ({ kind: 'lesson', status: 'todo', id, stage, move: 0, helped: false });
export const mistakeStep = (fens) => ({ kind: 'mistakes', status: 'todo', fens, at: 0, good: 0, missed: false });
export const puzzleStep = (tactics, count) =>
  ({ kind: 'puzzles', status: 'todo', count, at: 0, good: 0, missed: false, puzzle: pickPuzzle(tactics, puzzles).id });
export const gameStep = () => ({ kind: 'game', status: 'todo' });

// Puts another line in today's lesson step. A line you leave halfway keeps its place, in case you change back.
export function changeLine(step, id) {
  if (step.id === id) return;
  const { move, stage, helped, begun = false } = step;
  const parked = { ...step.parked, [step.id]: { move, stage, helped, begun } };
  Object.assign(step, { id, move: 0, stage: 'guided', helped: false, begun: false, ...parked[id], parked });
}

export const today = (now = Date.now()) => inDays(0, now);
export const findPuzzle = (id) => puzzles.find((p) => p.id === id);
export const findLesson = (id) => lessons.find((l) => l.id === id);

export function loadGame(saved) {
  if (!saved) return null;
  try {
    const game = new Chess();
    game.loadPgn(saved.pgn);
    return game.history().length && !game.isGameOver() ? { ...saved, game } : null;
  } catch { return null; }
}

// The game to carry on: the current one, or the one put aside once the current one is over.
export const openGame = (store) => loadGame(store.read('game', null)) ?? loadGame(store.read('aside', null));

export function buildSession(store, now = Date.now()) {
  const done = store.read('done', []);
  const lapsed = store.read('practised', {});
  const due = dueMistakes(store.read('mistakes', []), now).slice(0, MAX_MISTAKES);
  const tactics = store.read('tactics', newTactics);
  const steps = [];
  if (due.length) steps.push(mistakeStep(due.map((m) => m.fen)));

  const fresh = lessons.find((l) => !done.includes(l.id));
  const oldest = [...lessons].sort((a, b) => (lapsed[a.id] ?? 0) - (lapsed[b.id] ?? 0))[0];
  const line = fresh ? lessonStep(fresh.id) : lessonStep(oldest.id, 'memory');
  steps.push({ ...line, suggested: line.id });

  // Puzzles and games need a first line, unless you have already tried them on your own.
  if (done.length || tactics.seen.length) steps.push(puzzleStep(tactics, EXERCISES - due.length));
  if (done.length || openGame(store)) steps.push(gameStep());
  return { day: today(now), steps };
}

export function lineEnd(lesson) {
  const game = new Chess();
  for (const { white, black } of lesson.steps) {
    game.move(white);
    if (black) game.move(black);
  }
  return game;
}

// What the player reads about a step, and the position drawn next to it.
export function describe(step, store) {
  if (step.kind === 'mistakes') {
    const n = step.fens.length;
    const first = store.read('mistakes', []).find((m) => m.fen === step.fens[Math.min(step.at, n - 1)]);
    return {
      short: n === 1 ? 'Mistake' : 'Mistakes',
      next: n === 1 ? 'fix your mistake' : `fix ${n} mistakes`,
      title: n === 1 ? 'Fix a mistake from your game' : `Fix ${n} mistakes from your games`,
      why: first ? `You played ${first.played} here and the coach stopped you. Find a better move.` : 'The coach stopped you in these positions.',
      fen: step.fens[0],
      side: step.fens[0].split(' ')[1],
    };
  }
  if (step.kind === 'lesson') {
    const lesson = findLesson(step.id);
    const review = store.read('done', []).includes(step.id) && step.status === 'todo';
    return {
      short: 'Line',
      next: review ? `replay “${lesson.name}”` : `learn “${lesson.name}”`,
      title: review ? `Replay “${lesson.name}”` : `Learn “${lesson.name}”`,
      why: review ? 'You know this line. Play it again to keep it.' : lesson.summary,
      fen: lineEnd(lesson).fen(),
      side: 'w',
    };
  }
  if (step.kind === 'puzzles') {
    const name = step.count === 1 ? '1 puzzle' : `${step.count} puzzles`;
    return {
      short: step.count === 1 ? 'Puzzle' : 'Puzzles',
      next: `solve ${name}`,
      title: `Solve ${name}`,
      why: `From real London games, chosen for your rating of ${store.read('tactics', newTactics).rating}.`,
      fen: findPuzzle(step.puzzle)?.fen,
      side: 'w',
    };
  }
  const saved = openGame(store);
  if (!saved || step.status === 'done') {
    return {
      short: 'Game', next: 'play a game', title: 'Play a game',
      why: 'You play Stockfish, and the coach stops you after a serious mistake.',
      fen: loadGame(store.read('game', null))?.game.fen() ?? new Chess().fen(), side: store.read('game', {})?.side ?? 'w',
    };
  }
  const { game, side } = saved;
  const count = Math.ceil(game.history().length / 2);
  return {
    short: 'Game', next: 'carry on your game', title: 'Carry on your game',
    why: `You have ${side === 'w' ? 'White' : 'Black'} and stopped after ${count === 1 ? 'one move' : `${count} moves`}. The coach is watching.`,
    fen: game.fen(), side,
  };
}
