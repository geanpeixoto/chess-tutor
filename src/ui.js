// Storage, the shared board and the coach panel. Each kind of step registers a mode here.
import { Chess } from 'chess.js';
import { material, tray } from './material.js';
import { collect, nameOf, newBook, pages, startChapter } from './record.js';
import { Chessground } from '@lichess-org/chessground';

export const $ = (id) => document.getElementById(id);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const colorName = { w: 'white', b: 'black' };

export const store = {
  read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`chess-tutor:${key}`)) ?? fallback; } catch { return fallback; }
  },
  write(key, value) {
    try { localStorage.setItem(`chess-tutor:${key}`, JSON.stringify(value)); } catch { /* Progress is optional. */ }
  },
};

// A mode has: enter(), board(), move(move), controls(), place(), actions, and optionally busy() and foot(). With trays: true, the taken pieces show next to the board.
// Lessons also have map() and stops(). Other modes write to a record, which fills the same space.
const modes = {};
const said = {};
const books = {};
const shared = {}; // Actions that work in every view.
let current = null, trouble = '', typing = false;
let cursor = null; // The earlier position on the board, or null for the live one.

export const addMode = (name, mode) => { modes[name] = mode; };
export const addActions = (actions) => Object.assign(shared, actions);

// mark is a chess annotation: ! good, ?! doubtful, ? mistake, ?? blunder.
// say() also writes to the record. A paragraph given as { now } shows only while the position is live. say.brief() adds only the mark to the move, and say.quiet() stays off the record.
export function speaker(name) {
  const tell = (extra) => (title, mark, ...paragraphs) => {
    const text = paragraphs.filter(Boolean);
    said[name] = { title, mark, text };
    if (extra && books[name]) books[name].note = { title, mark, text: text.filter((p) => !p.now), brief: false, ...extra };
  };
  const say = tell({});
  say.brief = tell({ brief: true });
  say.quiet = tell(null);
  say.open = (book) => { books[name] = { book: book ?? newBook(), note: null }; };
  say.chapter = (heading) => startChapter(books[name].book, heading);
  say.book = () => {
    write(name);
    return books[name].book;
  };
  return say;
}

function write(name) {
  const { book, note } = books[name];
  collect(book, modes[name].board(), note);
  books[name].note = null;
}

const stops = () => modes[current].stops?.() ?? books[current].book.entries;
const near = (from, by) => {
  const list = stops();
  let i = from + by;
  while (list[i]?.heading) i += by;
  return list[i] ? i : null;
};

function paint({ title, mark, text } = { title: '', text: [] }) {
  const make = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
  const heading = make('h2', title);
  if (mark) heading.append(' ', Object.assign(make('span', mark), { className: 'mark', ariaHidden: 'true' }));
  const parts = [heading, ...text.map((p) => make('p', p.now ?? p))];
  // Unchanged text stays in place, so a screen reader does not repeat it.
  if (parts.map((p) => p.outerHTML).join('') !== $('say').innerHTML) $('say').replaceChildren(...parts);
}

export function setTrouble(text) {
  trouble = text;
  render();
}

export function openMode(name, options) {
  current = name;
  cursor = null;
  shutDrawer();
  document.body.dataset.view = 'step';
  $('step').classList.toggle('trays', !!modes[name].trays); // Before the board measures itself.
  typing = false;
  board.redrawAll(); // The board was hidden, so it has to measure itself again.
  board.set({ animation: { enabled: false } }); // Pieces should not slide in from another step.
  modes[name].enter(options);
  render();
  board.set({ animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches } });
  scrollTo(0, 0);
  $('say').focus({ preventScroll: true });
}

export function closeMode() {
  current = null;
  board.setAutoShapes([]); // Arrows cannot be drawn on a hidden board.
  document.body.dataset.view = 'home';
  scrollTo(0, 0);
}

const board = Chessground($('board'), {
  movable: { free: false, events: { after: dropped } },
  drawable: { enabled: false },
});

async function dropped(from, to) {
  const mode = modes[current];
  const options = mode.board().game.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);
  if (!options[0]?.promotion) return mode.move({ from, to, promotion: 'q' });
  const promotion = await ask('promote');
  if (promotion) mode.move({ from, to, promotion });
  else render();
}

// Opens a dialog and returns the value of the button pressed, or '' when it is closed with Escape.
export function ask(id) {
  const dialog = $(id);
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true }));
}

// On a phone the map or record opens over the page. In a wide window it sits above the coach.
const phone = matchMedia('(max-width: 860px)');
function placeSide() {
  shutDrawer();
  if (phone.matches) $('drawer').append($('side'));
  else document.querySelector('.column').prepend($('side'));
}
function shutDrawer() {
  if ($('drawer').open) $('drawer').close();
}
phone.addEventListener('change', placeSide);
placeSide();

function paintSide(mode) {
  const map = mode.map?.(cursor);
  $('side-title').textContent = map ? 'Opening map' : 'Record';
  $('side-note').textContent = map ? map.note : '';
  $('open-side').textContent = map ? 'Map' : 'Record';
  $('side-body').className = map ? '' : 'record';
  const html = map ? map.html : pages(books[current].book, cursor) || '<p>Moves and the coach’s comments are written here.</p>';
  if ($('side-body').innerHTML !== html) $('side-body').innerHTML = html;
  const here = $('side-body').querySelector('.record [aria-current]');
  if (cursor !== null) here?.scrollIntoView({ block: 'nearest' });
  else if (!map) $('side-body').scrollTop = 1e6;
}

export function render() {
  if (!current) return;
  const mode = modes[current];
  const active = document.activeElement?.closest?.('#step [data-act], #drawer [data-act]');
  const focus = active && { ...active.dataset };
  if (books[current]) write(current);
  const list = stops();
  if (cursor !== null && (!list[cursor] || cursor === list.length - 1)) cursor = null;
  const past = cursor === null ? null : list[cursor];
  const live = mode.board();

  const busy = trouble && mode.engine ? trouble : mode.busy?.() ?? '';
  $('busy').textContent = past ? '' : busy;
  $('busy').className = busy && !trouble ? 'thinking' : '';
  if (past) paint({ title: past.title ?? `${past.color === 'w' ? 'White' : 'Black'} played ${past.san}`, mark: past.mark, text: past.text ?? [] });
  else paint(said[current]);
  $('controls').innerHTML = past ? '<button class="main" data-act="live">Back to where you were</button>' : mode.controls();
  paintSide(mode);

  $('place').textContent = past ? `Looking back at ${nameOf(past)}` : mode.place();
  $('step').classList.toggle('past', !!past);
  $('prev').disabled = near(cursor ?? list.length - 1, -1) === null;
  $('later').disabled = !past;
  if (shared.over()) typing = false;
  $('type').hidden = shared.over();
  $('type').disabled = !!past || !live.canMove;
  $('type').setAttribute('aria-expanded', typing);
  $('typed').hidden = !typing || !!past;
  $('foot').innerHTML = `${mode.foot?.() ?? ''}${shared.foot()}`;
  if (focus && !document.contains(active)) {
    const same = [...document.querySelectorAll('#step [data-act], #drawer [data-act]')]
      .find((b) => b.dataset.act === focus.act && b.dataset.value === focus.value && !b.disabled && b.offsetWidth);
    (same ?? $('say')).focus({ preventScroll: true });
  }
  if (past) draw({ game: new Chess(past.fen), side: live.side, canMove: false, marks: past.marks, last: past.last });
  else draw(live);
}

// marks: [{ from, to, brush }]. Without `to`, the square gets a circle.
function draw({ game, side, canMove, marks = [], last }) {
  const dests = new Map();
  if (canMove) for (const m of game.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
  const latest = game.history({ verbose: true }).at(-1);
  last ??= latest && [latest.from, latest.to];
  board.set({
    fen: game.fen(),
    orientation: colorName[side],
    turnColor: colorName[game.turn()],
    check: game.isCheck(),
    lastMove: last,
    movable: { color: canMove ? colorName[side] : undefined, dests },
  });
  board.setAutoShapes(marks.map(({ from, to, brush }) => ({ orig: from, dest: to, brush })));
  $('san').readOnly = !canMove;
  if (modes[current].trays) paintTrays(game.fen(), side);
}

function paintTrays(fen, side) {
  const counts = material(fen);
  const other = side === 'w' ? 'b' : 'w';
  for (const [id, who, taker, victim] of [['yours', 'You', side, other], ['theirs', 'Your opponent', other, side]]) {
    const { html, label } = tray(counts[taker], colorName[victim]);
    $(id).innerHTML = html;
    $(id).ariaLabel = `${who} took ${label}`;
  }
}

function seek(index) {
  cursor = index;
  shutDrawer();
  render();
}

addActions({
  seek: (i) => seek(Number(i)),
  live: () => {
    seek(null);
    $('say').focus({ preventScroll: true });
  },
  earlier: () => seek(near(cursor ?? stops().length - 1, -1)),
  later: () => seek(near(cursor, 1)),
  side: () => $('drawer').open ? shutDrawer() : $('drawer').showModal(),
  type() {
    typing = !typing;
    $('typed-note').textContent = '';
    render();
    if (typing) $('san').focus();
  },
});

document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]');
  if (!button) return;
  const { act, value } = button.dataset;
  const own = modes[current]?.actions[act];
  if (own) cursor = null; // Acting on the game always happens at the live position.
  (own ?? shared[act])(value);
});

$('typed').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('san');
  const text = input.value.trim();
  if (input.readOnly || !text) return;
  let move;
  try {
    const { from, to, promotion } = new Chess(modes[current].board().game.fen()).move(text);
    move = { from, to, promotion };
  } catch {
    $('typed-note').textContent = `“${text}” is not a legal move here. Knights use N, and captures look like Nxe5.`;
    return;
  }
  input.value = $('typed-note').textContent = '';
  modes[current].move(move);
});
