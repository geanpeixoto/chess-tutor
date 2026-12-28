import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/engine.js';
import { review, pickReply } from '../src/coach.js';
import { Chess } from 'chess.js';
import { startUci } from './uci.mjs';

test('coach reviews real positions', async (t) => {
  const engine = createEngine(startUci());
  t.after(engine.stop);
  const judge = async (fen, san) => {
    const [before] = await engine.analyse(fen);
    const g = new Chess(fen);
    const { from, to, promotion } = g.move(san);
    const after = g.isGameOver() ? null : (await engine.analyse(g.fen()))[0];
    return review(fen, { from, to, promotion }, before, after);
  };
  const start = new Chess().fen();

  await t.test('a normal opening move is not criticised', async () => {
    assert.match((await judge(start, 'd4')).verdict, /best|good/);
  });
  await t.test('losing the queen is a mistake that names the capture', async () => {
    const r = await judge('rnbqkbnr/ppp1pppp/8/3p4/8/4P3/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Qg4');
    assert.equal(r.verdict, 'mistake');
    assert.match(r.text, /Bxg4.*take your queen/);
    assert.deepEqual(r.threat, { from: 'c8', to: 'g4' });
  });
  await t.test('allowing mate in one is reported', async () => {
    const r = await judge('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g4');
    assert.equal(r.verdict, 'mistake');
    assert.match(r.text, /Qh4#, checkmate/);
  });
  await t.test('missing checkmate is reported', async () => {
    const r = await judge('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'Ra2');
    assert.match(r.better, /Ra8# was checkmate/);
    assert.equal(r.threat, undefined, 'a quiet reply gets no arrow');
  });
  await t.test('delivering checkmate is praised', async () => {
    assert.equal((await judge('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'Ra8#')).verdict, 'best');
  });
  await t.test('stalemating in a won position is a mistake', async () => {
    const r = await judge('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'Qf7');
    assert.equal(r.verdict, 'mistake');
    assert.match(r.text, /draw/);
  });
});

test('the opponent plays weaker moves only when asked to', () => {
  const lines = [{ cp: 50, pv: ['a'] }, { cp: 0, pv: ['b'] }, { cp: -400, pv: ['c'] }];
  assert.equal(pickReply(lines, 0, () => 0.999), 'a');
  assert.equal(pickReply(lines, 220, () => 0.999), 'c');
  assert.equal(pickReply(lines, 35, () => 0.9), 'b');
  assert.equal(pickReply(lines, 35, () => 0), 'a');
});
