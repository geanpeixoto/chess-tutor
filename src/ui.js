// The shared board, message area and tab switching. Each mode registers itself here.
import { Chess } from 'chess.js';
import { Chessground } from '@lichess-org/chessground';

export const $ = (id) => document.getElementById(id);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const colorName = { w: 'white', b: 'black' };

export const store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`chess-tutor:${key}`)) ?? fallback; } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(`chess-tutor:${key}`, JSON.stringify(value)); } catch { /* Progress is optional. */ }
  },
};

// A mode has: color(), controls(), board(), move(move), actions, and optionally enter() and track().
const modes = {};
const said = {};
let current;

export function addMode(name, mode) {
  modes[name] = mode;
}

// Each mode keeps its own message, so it is still there when you come back to the tab.
export const speaker = (name) => (title, ...paragraphs) => {
  said[name] = [title, ...paragraphs.filter(Boolean)];
  if (name === current) paint();
};

function paint() {
  const [title, ...paragraphs] = said[current] ?? [''];
  const make = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  $('say').replaceChildren(make('h2', title), ...paragraphs.map((p) => make('p', p)));
}

export function open(name) {
  if (name === current) return;
  current = name;
  modes[name].enter?.();
  paint();
  render();
}

const board = Chessground($('board'), {
  movable: { free: false, events: { after: (from, to) => modes[current].move({ from, to, promotion: 'q' }) } },
  drawable: { enabled: false },
});

export function render() {
  const mode = modes[current];
  document.documentElement.style.setProperty('--line', mode.color());
  document.querySelectorAll('nav button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.value === current));
  const focus = document.activeElement?.closest?.('#controls [data-act]')?.dataset;
  $('track').innerHTML = mode.track?.() ?? '';
  $('controls').innerHTML = mode.controls();
  if (focus) [...$('controls').querySelectorAll('[data-act]')].find((b) => b.dataset.act === focus.act && b.dataset.value === focus.value)?.focus();
  draw(mode.board());
}

// marks: [{ from, to, brush }]. Without `to`, the square gets a circle.
function draw({ game, side, canMove, marks = [] }) {
  const dests = new Map();
  if (canMove) for (const m of game.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
  const last = game.history({ verbose: true }).at(-1);
  board.set({
    fen: game.fen(),
    orientation: colorName[side],
    turnColor: colorName[game.turn()],
    check: game.isCheck(),
    lastMove: last && [last.from, last.to],
    movable: { color: canMove ? colorName[side] : undefined, dests },
  });
  board.setAutoShapes(marks.map(({ from, to, brush }) => ({ orig: from, dest: to, brush })));
  $('san').readOnly = !canMove;
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const { act, value } = button.dataset;
  if (act === 'view') open(value);
  else modes[current].actions[act](value);
});

$('typed').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('san');
  const text = input.value.trim();
  if (input.readOnly || !text) return;
  input.value = '';
  let move;
  try {
    const { from, to, promotion } = new Chess(modes[current].board().game.fen()).move(text);
    move = { from, to, promotion };
  } catch {
    speaker(current)('That move is not legal', `Check the spelling of “${text}”. Knights use N, and captures look like Nxe5.`);
    return;
  }
  modes[current].move(move);
});
