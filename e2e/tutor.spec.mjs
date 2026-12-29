import { expect, test } from '@playwright/test';
import { Chess } from 'chess.js';
import { lessons } from '../src/lessons.js';
import puzzles from '../src/puzzles.json' with { type: 'json' };
import { openTutor, progress } from './tutor.mjs';

const line = (id) => lessons.find((l) => l.id === id);

// Plays the solution of the puzzle on the board.
async function solvePuzzle(page, t) {
  const step = (await t.saved('session')).steps.find((s) => s.kind === 'puzzles');
  const { fen, moves: solution } = puzzles.find((p) => p.id === step.puzzle);
  const [moves, game] = [solution.split(' '), new Chess(fen)];
  for (let k = 1; k < moves.length; k += 2) {
    const reply = game.move(moves[k - 1]).san;
    await expect(page.locator('#side [aria-current]')).toContainText(reply);
    await t.ready();
    game.move(moves[k]);
    await t.play(moves[k].slice(0, 2), moves[k].slice(2, 4));
    if (moves[k][4]) await page.locator('#promote button').first().click();
  }
}

test('a first line, from the first move to the end of the day', async ({ page }) => {
  const t = await openTutor(page);
  await expect(page.locator('#plan li')).toHaveCount(1);
  await t.act('begin');
  await t.ready();
  await t.play('g1', 'f3');
  await t.says('Nf3 is not in this line');
  await t.fits();
  await t.play('d2', 'd4');
  await t.says('Play Bf4');
  await page.reload();
  await expect(page.locator('#go')).toContainText('Carry on');
  await t.act('begin');
  await t.says('Play Bf4');
  await t.playLine(line('main'), 1);
  await t.act('stage');
  await t.playLine(line('main'));
  await t.says('Line complete');
  await t.fits();
  await t.act('advance');
  await expect(page.locator('#title')).toHaveText('Done for today');
  await t.act('round');
  await expect(page.locator('#plan li')).toHaveCount(3);
});

test('a full day: a mistake, a line, puzzles and a game', async ({ page }) => {
  const t = await openTutor(page, progress());
  await t.act('begin');
  await t.ready();
  await t.play('f1', 'a6');
  await t.says('same mistake');
  await t.fits();
  await t.act('retry');
  await t.act('answer');
  await t.says('The move is');
  const [, san] = (await page.locator('#say').innerText()).match(/The move is (\S+)/);
  const best = new Chess(progress().mistakes[0].fen).move(san);
  await t.play(best.from, best.to);
  await t.says('That works');
  await t.act('advance');

  await t.playLine(line('queen-b6'));
  await t.act('stage');
  await t.playLine(line('queen-b6'));
  await t.act('advance');

  // Puzzles keep coming, well past the three that used to make a set.
  for (let i = 1; i <= 5; i++) {
    await solvePuzzle(page, t);
    await expect(page.locator('.tally')).toHaveText(`${i} of ${i} solved`);
    await expect(page.locator('#controls .main')).toHaveText('Next puzzle');
    await t.fits();
    await t.act('next');
  }
  await expect(page.locator('#side')).toContainText('Puzzle 6');
  await page.getByRole('button', { name: 'Stop puzzles' }).click();
  await t.ready();
  await t.act('stop');
  await expect(page.locator('#title')).toHaveText('Done for today');
  await expect(page.locator('#plan')).toContainText('5 of 5 solved');
  await t.fits();
});

test('a blunder can be taken back, and a new game keeps the old one', async ({ page }) => {
  const t = await openTutor(page, progress());
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.play('f1', 'a6');
  await t.says('Ba6 is a mistake');
  await t.fits();
  await t.act('reveal');
  await t.act('takeback');
  await t.says('taken back');
  await t.act('new');
  await page.keyboard.press('Escape');
  expect((await t.saved('game')).pgn).toContain('c5');
  await t.act('new');
  await page.locator('#new-game [value=b]').click();
  await t.says('New game');
  await t.ready();
  expect((await t.saved('aside')).pgn).toContain('c5');
  expect(await t.saved('strength'), 'a blunder taken back does not lower the level').toBe(3);
  await t.act('swap');
  await t.says('Carry on your game');
  expect((await t.saved('game')).pgn).toContain('c5');
});

test('a new game suggests your level and lets you pick another', async ({ page }) => {
  const t = await openTutor(page, progress());
  const level = (n) => page.locator('#new-game').getByRole('radio', { name: `Level ${n}` });
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.act('new');
  await expect(level(4)).toBeChecked();
  await expect(page.locator('#new-game').getByRole('radio', { name: 'suggested for you' })).toHaveValue('3');
  await t.fits();
  await level(7).check();
  await page.locator('#new-game [value=w]').click();
  await expect(page.locator('#place')).toContainText('level 7 of 9');
  await t.act('new');
  await expect(level(4), 'choosing a level does not change your own').toBeChecked();
  await page.keyboard.press('Escape');
  await t.act('swap');
  await expect(page.locator('#place'), 'the other game keeps its opponent').toContainText('level 4 of 9');
  await page.reload();
  await page.locator('#choices [data-value="game"]').click();
  await expect(page.locator('#place')).toContainText('level 4 of 9');
});

test('beating a stronger opponent raises the suggestion', async ({ page }) => {
  const t = await openTutor(page, { done: ['main'], strength: 2, game: { pgn: '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6', side: 'w', opponent: 5 } });
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.play('h5', 'f7');
  await t.says('Your level is now 7 of 9, up from 3.');
  await t.act('new');
  await expect(page.locator('#new-game').getByRole('radio', { name: 'Level 7, suggested for you', exact: true })).toBeChecked();
  await page.reload();
  await page.locator('#choices [data-value="game"]').click();
  await expect(page.locator('#place'), 'after a finished game, the next one is at the suggested level').toContainText('level 7 of 9');
});

test('a chosen level survives a reload before the first move', async ({ page }) => {
  const t = await openTutor(page, { done: ['main'], strength: 3 });
  await page.locator('#choices [data-value="game"]').click();
  await t.act('new');
  await page.locator('#new-game').getByRole('radio', { name: 'Level 7' }).check();
  await page.locator('#new-game [value=w]').click();
  await expect(page.locator('#place')).toContainText('level 7 of 9');
  await page.reload();
  await page.locator('#choices [data-value="game"]').click();
  await expect(page.locator('#place')).toContainText('level 7 of 9');
});

test('leaving a lost game suggests an easier opponent', async ({ page }) => {
  const saved = progress();
  const t = await openTutor(page, { ...saved, game: { ...saved.game, chance: 0.05 } });
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.act('new');
  await expect(page.locator('#new-game').getByRole('radio', { name: 'Level 3, suggested for you', exact: true })).toBeChecked();
  await page.keyboard.press('Escape');
  expect(await t.saved('strength'), 'staying does not count as a loss').toBe(3);
  await t.act('new');
  await page.locator('#new-game [value=w]').click();
  await t.says('You were losing the last game, so your level is now 3 of 9, down from 4.');
  await expect(page.locator('#place')).toContainText('level 3 of 9');
});

test('the record keeps comments, and looking back does not lose your place', async ({ page }) => {
  const t = await openTutor(page, progress());
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.play('f1', 'a6');
  await t.says('is a mistake');
  await t.act('takeback');
  await t.ready();
  await t.play('c2', 'c3');
  await t.act('earlier');
  await page.waitForTimeout(3000); // Long enough for the opponent to reply.
  await expect(page.locator('#place')).toContainText('Looking back');
  await t.act('live');
  await t.says('Your last move');
  const before = await t.side();
  expect(before).toMatch(/Ba6 is a mistake \?\?.*Taken back.*5\. c3/s);
  await page.reload();
  await t.act('begin');
  await t.ready();
  expect(await t.side()).toBe(before);
  if (t.phone) await t.act('side');
  await page.locator('#side .note.bad').click();
  await expect(page.locator('#board cg-container svg line')).toHaveCount(1);
  await expect(page.locator('#drawer')).not.toBeVisible();
  await t.fits();
  await page.locator('[data-act=live]').press('Enter');
  await expect(page.locator('#say')).toBeFocused();
});

test('the map holds only lines, and memory hides the moves to come', async ({ page }) => {
  const t = await openTutor(page, progress());
  await expect(page.locator('#home-map .route')).toHaveCount(4);
  await page.locator('#home-map [data-value="lesson:queen-b6"]').click();
  await t.ready();
  await t.act('stage');
  await expect(page.locator('#side .san')).toHaveCount(0);
  await t.play('d2', 'd4');
  await expect(page.locator('#side .san')).toHaveText(['d4']);
});

test("another line can become today's line", async ({ page }) => {
  const t = await openTutor(page);
  await page.locator('#home-map [data-value="lesson:bishop-chase"]').click();
  await t.ready();
  await expect(page.locator('#strip li')).toHaveText([/Line/]);
  await t.play('d2', 'd4');
  await t.says('Play Bf4');
  if (t.phone) await t.act('side');
  await page.locator('#side [data-value="lesson:main"]').click();
  await t.says('Play d4');
  await page.getByRole('button', { name: 'Back to today’s plan' }).click();
  await t.act('change-line');
  await page.locator('#line-options [value=bishop-chase]').click();
  await expect(page.locator('#plan')).toContainText('Bishop chase');
  await t.act('begin');
  await t.says('Play Bf4');
  await t.fits();
});

test('skipped steps come back, and a move can be typed', async ({ page }) => {
  const t = await openTutor(page, progress());
  await t.act('begin');
  await t.ready();
  await t.act('skip');
  await t.act('home');
  await t.act('redo');
  await t.says('Find a better move');
  await t.act('home');
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.act('type');
  await page.locator('#san').fill('Zz');
  await page.keyboard.press('Enter');
  await expect(page.locator('#typed-note')).toContainText('not a legal move');
  await page.locator('#san').fill('Ba6');
  await page.keyboard.press('Enter');
  await t.says('is a mistake');
});

test('a pawn can become a knight, and checkmate ends the game', async ({ page }) => {
  const saved = (pgn) => ({ done: ['main'], game: { pgn, side: 'w' } });
  let t = await openTutor(page, saved('1. a4 b5 2. axb5 a6 3. bxa6 Nc6 4. a7 Rb8'));
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.play('a7', 'b8');
  await page.locator('#promote [value=n]').click();
  await expect(page.locator('#side')).toContainText('axb8=N');
  t = await openTutor(page, saved('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6'));
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await t.play('h5', 'f7');
  await t.says('Checkmate, you won');
});

test('a game shows the pieces each side took, also when looking back', async ({ page }) => {
  const t = await openTutor(page, { done: ['main'], game: { pgn: '1. e4 d5 2. exd5 Qxd5 3. Nc3 Qxg2 4. Bxg2 Nf6', side: 'w' } });
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  const [yours, theirs] = [page.locator('#yours'), page.locator('#theirs')];
  await expect(yours).toHaveAccessibleName('You took 1 pawn, 1 queen, 8 ahead');
  await expect(yours).toHaveText('+8');
  await expect(yours.locator('piece.black')).toHaveCount(2);
  await expect(theirs).toHaveAccessibleName('Your opponent took 2 pawns');
  await t.fits();
  await t.act('earlier');
  await t.act('earlier');
  await expect(yours).toHaveAccessibleName('You took 1 pawn');
  await expect(theirs).toHaveAccessibleName('Your opponent took 2 pawns, 1 ahead');
});

test('progress from the first version of the app still loads', async ({ page }) => {
  const t = await openTutor(page, { done: ['main', 'queen-b6'], game: { pgn: '1. d4 d5 2. Bf4 Nf6', side: 'w', level: 'casual' } });
  await expect(page.locator('#learned')).toHaveText('2 of 4 learned');
  await page.locator('#choices [data-value="game"]').click();
  await t.ready();
  await expect(page.locator('#place')).toContainText('level 5 of 9');
});

test('a set of three puzzles left halfway in an older version can be left', async ({ page }) => {
  let t = await openTutor(page, progress());
  const { day } = await t.saved('session');
  const set = { kind: 'puzzles', status: 'todo', count: 3, at: 1, good: 1, missed: false, puzzle: null, begun: true };
  t = await openTutor(page, { ...progress(), session: { day, steps: [set, { kind: 'game', status: 'todo' }] } });
  await t.act('begin');
  await t.ready();
  await expect(page.locator('#place')).toHaveText('London puzzle 2');
  await page.locator('#foot button').first().click();
  await t.says('Carry on your game');
});

test("today's puzzles carry on after you leave them", async ({ page }) => {
  const t = await openTutor(page, progress());
  const puzzlesAgain = () => page.locator('#choices [data-value="puzzles"]').click();
  await puzzlesAgain();
  await solvePuzzle(page, t);
  await expect(page.locator('.tally')).toHaveText('1 of 1 solved');
  // Leave from a finished puzzle, then from the middle of the next one.
  await page.reload();
  await puzzlesAgain();
  await expect(page.locator('#place')).toHaveText('London puzzle 2');
  await t.ready();
  await page.reload();
  await puzzlesAgain();
  await expect(page.locator('#place')).toHaveText('London puzzle 2');
  await solvePuzzle(page, t);
  await expect(page.locator('.tally')).toHaveText('2 of 2 solved');
  await page.getByRole('button', { name: 'Back to today’s plan' }).click();
  await expect(page.locator('#plan')).toContainText('2 of 2 solved');
});
