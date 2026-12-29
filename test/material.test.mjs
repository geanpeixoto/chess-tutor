import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { material } from '../src/material.js';

test('nothing is taken at the start', () => {
  assert.deepEqual(material(new Chess().fen()), { w: { taken: [], ahead: 0 }, b: { taken: [], ahead: 0 } });
});

test('each side lists what it took, cheapest first, and the leader gets the difference', () => {
  // Missing for Black: two pawns, a knight and the queen. Missing for White: a pawn and a rook.
  const { w, b } = material('r1b1kbnr/pp1p1ppp/8/8/8/8/PPPPPPP1/RNBQKBN1 w Qkq - 0 1');
  assert.deepEqual(w, { taken: ['p', 'p', 'n', 'q'], ahead: 8 });
  assert.deepEqual(b, { taken: ['p', 'r'], ahead: 0 });
});

test('a promoted pawn is not a taken pawn, but it counts for the difference', () => {
  const game = new Chess();
  for (const move of ['a4', 'b5', 'axb5', 'a6', 'bxa6', 'Nc6', 'a7', 'Rb8', 'axb8=Q']) game.move(move);
  // White took two pawns and a rook, and turned a pawn into a queen: 7 + 8.
  assert.deepEqual(material(game.fen()), { w: { taken: ['p', 'p', 'r'], ahead: 15 }, b: { taken: [], ahead: 0 } });
});
