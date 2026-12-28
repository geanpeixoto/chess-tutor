import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { readFile } from 'node:fs/promises';
import { newTactics, ratePuzzle, pickPuzzle, nextStrength, STRENGTHS, addMistake, dueMistakes, reviewMistake } from '../src/level.js';
import { toMove } from '../src/coach.js';

const puzzles = JSON.parse(await readFile(new URL('../src/puzzles.json', import.meta.url)));

function seeded(seed) {
  return () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
}

test('every puzzle is a legal London puzzle for White', () => {
  assert.equal(new Set(puzzles.map((p) => p.id)).size, puzzles.length);
  for (const p of puzzles) {
    const game = new Chess(p.fen);
    const moves = p.moves.split(' ');
    assert.equal(game.turn(), 'b', p.id);
    assert.equal(moves.length % 2, 0, `${p.id} ends on the player's move`);
    moves.forEach((m) => game.move(toMove(m)));
    if (/mate/i.test(p.theme)) assert.ok(game.isCheckmate(), `${p.id} ends in mate`);
  }
});

test('puzzles find the level of players of different skill', () => {
  for (const skill of [600, 1000, 1500, 2000]) {
    let total = 0;
    for (let run = 1; run <= 20; run++) {
      const random = seeded(run * 7919 + skill);
      let me = newTactics;
      for (let i = 0; i < 40; i++) {
        const p = pickPuzzle(me, puzzles, random);
        me = ratePuzzle(me, p, random() < 1 / (1 + 10 ** ((p.rating - skill) / 400)));
      }
      total += me.rating;
    }
    assert.ok(Math.abs(total / 20 - skill) < 120, `skill ${skill} was rated ${Math.round(total / 20)}`);
  }
});

test('puzzles get harder after a solve and easier after a miss', () => {
  const p = puzzles.find((x) => x.rating >= 600);
  assert.ok(ratePuzzle(newTactics, p, true).rating > newTactics.rating);
  assert.ok(ratePuzzle(newTactics, p, false).rating < newTactics.rating);
});

test('puzzles repeat only when all have been seen', () => {
  const few = puzzles.slice(0, 20);
  let me = newTactics;
  for (let i = 0; i < 20; i++) me = ratePuzzle(me, pickPuzzle(me, few), true);
  assert.equal(new Set(me.seen).size, 20);
  assert.ok(few.includes(pickPuzzle(me, few)));
});

test('the opponent follows results and stays in range', () => {
  assert.equal(nextStrength(2, 2, 'win', 0), 3);
  assert.equal(nextStrength(2, 2, 'win', 9), 2);
  assert.equal(nextStrength(2, 2, 'draw', 0), 2);
  assert.equal(nextStrength(2, 2, 'loss', 0), 1);
  assert.equal(nextStrength(0, 0, 'loss', 0), 0);
  assert.equal(nextStrength(STRENGTHS.length - 1, STRENGTHS.length - 1, 'win', 0), STRENGTHS.length - 1);
});

test('a chosen opponent moves the level only when the result says something new', () => {
  assert.equal(nextStrength(2, 6, 'win', 0), 7, 'beating a much stronger opponent');
  assert.equal(nextStrength(2, 6, 'win', 9), 2, 'beating one with a lot of help');
  assert.equal(nextStrength(2, 6, 'loss', 0), 2, 'losing to a stronger opponent');
  assert.equal(nextStrength(5, 1, 'win', 0), 5, 'beating a weaker opponent');
  assert.equal(nextStrength(5, 1, 'loss', 0), 4, 'losing to a weaker opponent');
});

test('mistakes come back on later days until learned', () => {
  const day = (n, hour = 9) => new Date(2027, 0, 1 + n, hour).getTime();
  const fen = new Chess().fen();
  let list = addMistake([], { fen }, day(0, 22));
  assert.equal(dueMistakes(list, day(0, 23)).length, 0);
  assert.equal(dueMistakes(list, day(1)).length, 1, 'due the next morning');
  assert.equal(reviewMistake(list, list[0], true, day(0, 23))[0].due, list[0].due, 'early success changes nothing');

  list = reviewMistake(list, list[0], true, day(1));
  assert.equal(dueMistakes(list, day(3)).length, 0);
  assert.equal(dueMistakes(list, day(4)).length, 1);
  list = reviewMistake(list, list[0], false, day(4));
  assert.equal(dueMistakes(list, day(5)).length, 1, 'a miss brings it back tomorrow');
  for (const n of [5, 8, 15, 36]) {
    assert.equal(dueMistakes(list, day(n)).length, 1, `due on day ${n}`);
    list = reviewMistake(list, list[0], true, day(n));
  }
  assert.equal(list.length, 0);
});

test('the same position is saved once', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 1';
  const list = addMistake(addMistake([], { fen }, 0), { fen: fen.replace('0 1', '4 9') }, 0);
  assert.equal(list.length, 1);
});
