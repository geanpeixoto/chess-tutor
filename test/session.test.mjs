import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSession, changeLine } from '../src/session.js';

const NOW = new Date(2026, 11, 28, 10).getTime();
const progress = (saved) => ({ read: (key, fallback) => saved[key] ?? fallback });
const plan = (saved) => buildSession(progress(saved), NOW).steps;
const mistake = (n, due) => ({ fen: `position ${n}`, due, stage: 0 });
const tactics = { rating: 700, solved: 1, missed: 0, seen: [] };

test('a first visit has one lesson', () => {
  assert.deepEqual(plan({}).map((s) => [s.kind, s.id]), [['lesson', 'main']]);
});

test('due mistakes come first and take places from the puzzles', () => {
  const mistakes = [1, 2, 3, 4].map((n) => mistake(n, NOW - 1)).concat(mistake(5, NOW + 1e9));
  const steps = plan({ done: ['main'], tactics, mistakes });
  assert.deepEqual(steps.map((s) => s.kind), ['mistakes', 'lesson', 'puzzles', 'game']);
  assert.deepEqual(steps[0].fens, ['position 1', 'position 2', 'position 3']);
  assert.equal(steps[2].count, 1);
  assert.equal(plan({ done: ['main'], tactics, mistakes: [mistake(5, NOW + 1e9)] })[1].count, 4);
});

test('when every line is learned, the one practised longest ago returns from memory', () => {
  const done = ['main', 'queen-b6', 'kingside-bishop', 'bishop-chase'];
  const practised = { main: 4, 'queen-b6': 2, 'kingside-bishop': 3, 'bishop-chase': 5 };
  const [lesson] = plan({ done, tactics, practised });
  assert.deepEqual([lesson.id, lesson.stage], ['queen-b6', 'memory']);
});

test('changing the line keeps the suggestion and your place in the line you left', () => {
  const [step] = plan({});
  Object.assign(step, { move: 3, helped: true });
  changeLine(step, 'bishop-chase');
  assert.deepEqual([step.id, step.move, step.helped, step.suggested], ['bishop-chase', 0, false, 'main']);
  step.move = 1;
  changeLine(step, 'main');
  assert.deepEqual([step.id, step.move, step.helped], ['main', 3, true]);
  changeLine(step, 'bishop-chase');
  assert.equal(step.move, 1);
});
