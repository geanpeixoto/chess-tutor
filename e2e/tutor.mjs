import assert from 'node:assert/strict';
import { Chess } from 'chess.js';

const APP = new URL('../chess-tutor.html', import.meta.url).href;
const DAY = 86400000;

// One line learned, one mistake due today, and a game where Ba6 loses a bishop.
export const progress = () => ({
  done: ['main'],
  tactics: { rating: 720, solved: 14, missed: 6, seen: [] },
  strength: 3,
  mistakes: [
    { fen: 'rnbqk2r/ppp2ppp/3bpn2/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R w KQkq - 2 5', lead: { fen: 'rnbqkb1r/ppp2ppp/4pn2/3p4/3P1B2/4PN2/PPP2PPP/RN1QKB1R b KQkq - 1 4', move: 'f8d6' }, played: 'Ba6', text: 'Black can play Nxa6 and take your bishop.', stage: 0, due: Date.now() - DAY },
    { fen: 'r1b1kbnr/pp2pppp/1qn5/2pp4/3P1B2/2P1P3/PP3PPP/RN1QKBNR w KQkq - 1 5', lead: { fen: 'r1bqkbnr/pp2pppp/2n5/2pp4/3P1B2/2P1P3/PP3PPP/RN1QKBNR b KQkq - 0 4', move: 'd8b6' }, played: 'Ba6', text: 'Black can play Qxa6 and take your bishop.', stage: 1, due: Date.now() + 2 * DAY },
  ],
  game: { pgn: '1. d4 d5 2. Bf4 Nf6 3. e3 e6 4. Nf3 c5', side: 'w', helps: 0, chance: 0.5, rated: false },
});

// Opens the app with saved progress and returns the things a player does.
export async function openTutor(page, saved = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(APP);
  await page.evaluate((entries) => {
    localStorage.clear();
    for (const [key, value] of entries) localStorage.setItem(`chess-tutor:${key}`, JSON.stringify(value));
  }, Object.entries(saved));
  await page.reload();

  const tutor = {
    phone: page.viewportSize().width < 800,
    act: (name) => page.locator(`[data-act="${name}"]:visible`).first().click(),
    says: (text) => page.locator('#say', { hasText: text }).waitFor({ timeout: 30_000 }),
    ready: () => page.waitForFunction(() => document.querySelector('#san').readOnly === false, null, { timeout: 30_000 }),
    saved: (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chess-tutor:${k}`)), key),
    side: () => page.locator('#side').textContent(),
    async play(from, to) {
      for (const square of [from, to]) {
        const box = await page.locator('#board cg-board').boundingBox();
        const black = await page.locator('#board .orientation-black').count();
        const [file, rank] = [square.charCodeAt(0) - 97, Number(square[1]) - 1];
        await page.mouse.click(box.x + ((black ? 7 - file : file) + 0.5) * box.width / 8, box.y + ((black ? rank : 7 - rank) + 0.5) * box.height / 8);
      }
    },
    async playLine(line, from = 0) {
      const game = new Chess();
      for (const [i, { white, black }] of line.steps.entries()) {
        const move = game.move(white);
        if (i >= from) {
          await tutor.ready();
          await tutor.play(move.from, move.to);
          await page.waitForFunction((n) => JSON.parse(localStorage.getItem('chess-tutor:session')).steps.find((s) => s.kind === 'lesson').move === n, i + 1);
        }
        if (black) game.move(black);
      }
    },
    // The coach's message and buttons must be on screen, with nothing wider than the window.
    async fits() {
      const view = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth - innerWidth,
        low: document.body.dataset.view === 'step' ? document.querySelector('#controls').getBoundingClientRect().bottom - innerHeight : 0,
      }));
      assert.equal(view.wide, 0, 'the page scrolls sideways');
      assert.ok(view.low <= 0, `the coach's buttons are ${view.low}px below the window`);
      assert.deepEqual(errors, []);
    },
  };
  return tutor;
}
