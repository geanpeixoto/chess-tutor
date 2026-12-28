import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { collect, newBook, pages, startChapter } from '../src/record.js';

const note = (title, mark = '', brief = false) => ({ title, mark, text: [`About ${title}.`], brief });
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('a move taken back stays in the record with its comment and arrow', () => {
  const [book, game] = [newBook(), new Chess()];
  game.move('d4');
  game.move('d5');
  collect(book, { game });
  game.move('Bh6');
  const arrow = { from: 'g8', to: 'h6', brush: 'red' };
  collect(book, { game, marks: [arrow] }, note('Bh6 is a mistake', '??'));
  const { fen } = book.entries.at(-1);
  game.undo();
  game.move('Bf4');
  collect(book, { game }, note('Best move', '!', true));
  assert.equal(words(pages(book, null)), '1. d4 d5 Bh6 is a mistake ?? Taken back About Bh6 is a mistake. 2. Bf4!');
  const wrong = book.entries.find((e) => e.undone);
  assert.deepEqual([wrong.fen, wrong.marks], [fen, [arrow]]);
});

test('a second comment on the same position does not replace the first', () => {
  const [book, game] = [newBook(), new Chess()];
  collect(book, { game }, note('Try d4'));
  collect(book, { game }, note('Try Nf3'));
  collect(book, { game }, note('Try Nf3'));
  game.move('d4');
  collect(book, { game });
  assert.equal(words(pages(book, null)), 'Try d4 About Try d4. Try Nf3 About Try Nf3. 1. d4');
});

test('the next puzzle does not mark the moves of the last one as taken back', () => {
  const book = newBook();
  for (const [heading, move] of [['Puzzle 1', 'd4'], ['Puzzle 2', 'e4']]) {
    startChapter(book, heading);
    const game = new Chess();
    game.move(move);
    collect(book, { game });
  }
  assert.equal(words(pages(book, null)), 'Puzzle 1 1. d4 Puzzle 2 1. e4');
  assert.equal(book.entries.some((e) => e.undone), false);
});

test('a saved record carries on after loading', () => {
  const [game, first] = [new Chess(), newBook()];
  game.move('d4');
  collect(first, { game });
  const book = JSON.parse(JSON.stringify(first));
  game.move('d5');
  collect(book, { game });
  assert.equal(words(pages(book, null)), '1. d4 d5');
});
