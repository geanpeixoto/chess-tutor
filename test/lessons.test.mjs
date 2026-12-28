// Every White move taught must be legal and close to the engine's best.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { lessons } from '../src/lessons.js';
import { createEngine } from '../src/engine.js';
import { score } from '../src/coach.js';
import { startUci } from './uci.mjs';

test('lessons teach sound moves', { concurrency: 4 }, async (t) => {
  await Promise.all(lessons.map((lesson) => t.test(lesson.name, async (t) => {
    const engine = createEngine(startUci());
    t.after(engine.stop);
    const game = new Chess();
    for (const { white, black } of lesson.steps) {
      const best = score((await engine.analyse(game.fen(), { depth: 15 }))[0]);
      game.move(white);
      const after = -score((await engine.analyse(game.fen(), { depth: 15 }))[0]);
      t.diagnostic(`${white} loses ${best - after}, eval ${after}`);
      assert.ok(best - after < 80, `${white} loses ${best - after} centipawns`);
      if (black) game.move(black);
    }
  })));
});
