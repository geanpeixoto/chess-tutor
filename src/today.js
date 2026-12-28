// The day's plan on the opening page, and the way from one step to the next.
import { Chessground } from '@lichess-org/chessground';
import { routes } from './routes.js';
import { lessons } from './lessons.js';
import { inDays, newTactics } from './level.js';
import { buildSession, changeLine, describe, gameStep, lessonStep, mistakeStep, puzzleStep, today } from './session.js';
import { $, addActions, ask, closeMode, colorName, openMode, store } from './ui.js';

const modeOf = { mistakes: 'practice', puzzles: 'practice', lesson: 'learn', game: 'play' };
const day = (time, options) => new Date(time).toLocaleDateString('en-GB', options);
const started = (s) => s.begun === true;

let session = store.read('session', null);
let active = null; // The step on screen. It is not in the session when the player chose it freely.

const save = () => store.write('session', session);
const upNext = () => session.steps.find((s) => s.status === 'todo');
const lineToday = () => session.steps.find((s) => s.kind === 'lesson' && s.status !== 'done');
const planned = (step) => session.steps.includes(step);

function refresh() {
  if (session?.day === today() && session.steps.length) return;
  session = buildSession(store);
  save();
}

// What a mode may ask of the session.
export const flow = {
  step: () => active,
  save,
  finish(result) {
    Object.assign(active, { status: 'done', result });
    save();
    strip();
  },
  reopen() {
    if (active.status !== 'done') return;
    Object.assign(active, { status: 'todo', result: undefined });
    save();
    strip();
  },
  advance: () => advance(),
  suggested: () => suggested(),
  // The one way forward after a step.
  nextButton(style = 'main') {
    const next = upNext();
    const label = !planned(active) ? 'Back to today' : next ? `Next: ${describe(next, store).next}` : 'Finish for today';
    return `<button class="${style}" data-act="advance">${label}</button>`;
  },
  // Leaves the line and starts a game from its last position.
  playFrom(moves) {
    const inPlan = session.steps.find((s) => s.kind === 'game' && s.status === 'todo');
    run(inPlan ? bringForward(inPlan) : gameStep(), { moves });
  },
};

// The line the plan picked today. Once that step is done, the first line you have not learned.
function suggested() {
  const step = lineToday();
  const done = store.read('done', []);
  return step ? step.suggested ?? step.id : lessons.find((l) => !done.includes(l.id))?.id;
}

function bringForward(step) {
  const rest = session.steps.filter((s) => s !== step);
  const at = rest.findIndex((s) => s.status === 'todo');
  rest.splice(at < 0 ? rest.length : at, 0, step);
  session.steps = rest;
  save();
  return step;
}

function run(step, options) {
  active = step;
  step.begun = true;
  save();
  strip();
  openMode(modeOf[step.kind], options);
}

function advance() {
  const next = planned(active) && upNext();
  if (next) run(next);
  else home(true);
}

function strip() {
  if (!planned(active)) {
    $('strip').innerHTML = `<li class="aside"><h1>${describe(active, store).short}</h1><span>Extra, not part of today’s plan</span></li>`;
    return;
  }
  $('strip').innerHTML = session.steps.map((s, i) => {
    const { short } = describe(s, store);
    const note = s.status === 'done' ? s.result : s.status === 'skipped' ? 'Skipped' : '';
    return `<li class="${s.status}${s === active ? ' here' : ''}"${s === active ? ' aria-current="step"' : ''}>
      <span class="no">${s.status === 'done' ? '✓' : i + 1}</span><span class="name">${short}</span>${note ? `<span class="outcome">${note}</span>` : ''}</li>`;
  }).join('');
}


function intro() {
  const { steps } = session;
  const done = steps.filter((s) => s.status === 'done').length;
  const next = upNext();
  if (!next) {
    const skipped = steps.length - done;
    const waiting = store.read('mistakes', []).filter((m) => m.due > Date.now()).sort((a, b) => a.due - b.due)[0];
    const line = lessons.find((l) => !store.read('done', []).includes(l.id));
    const ahead = [line && `Next time you learn “${line.name}”.`, waiting && `A saved mistake comes back ${waiting.due === inDays(1, Date.now()) ? 'tomorrow' : `on ${day(waiting.due, { weekday: 'long', day: 'numeric', month: 'long' })}`}.`];
    return {
      title: done ? 'Done for today' : 'Nothing played today',
      text: [skipped ? `${done} of ${steps.length} steps done. Skipped steps stay open below.` : steps.length > 1 ? `All ${steps.length} steps done.` : 'Your first line is done. From the next session there are puzzles and games too.', ...ahead],
    };
  }
  if (done || steps.some((s) => s.status === 'skipped') || started(next)) return {
    title: 'Today',
    text: [`${done} of ${steps.length} ${steps.length === 1 ? 'step' : 'steps'} done. ${started(next) ? 'You stopped partway through' : 'Next is'} step ${steps.indexOf(next) + 1}.`],
    button: `Carry on: ${describe(next, store).next}`,
  };
  if (steps.length === 1 && !store.read('done', []).length) return {
    title: 'Your first line',
    text: ['The London System is an opening for White that you can play against almost anything.', 'Today you build the position shown here. You play each move with an arrow to guide you, then again from memory.'],
    button: 'Start the first line',
  };
  return {
    title: 'Today',
    text: [`${steps.length} short steps, chosen from your progress.`, steps[0].kind === 'mistakes'
      ? `${steps[0].fens.length === 1 ? 'One saved mistake is due today, so it comes' : 'Your saved mistakes are due today, so they come'} first.`
      : steps[0].stage === 'guided' ? 'A new line comes first.' : 'You know every line, so today starts with a replay.'],
    button: 'Start today’s session',
  };
}

function row(step, i) {
  const { title, why } = describe(step, store);
  const now = step === upNext();
  const result = step.status === 'done' ? `<b>${step.result}</b>`
    : step.status === 'skipped' ? `Skipped <button data-act="redo" data-value="${i}">Do it now</button>`
    : now && started(step) ? 'Started' : '';
  return `<li class="${step.status}${now ? ' now' : ''}"><span class="no">${step.status === 'done' ? '✓' : i + 1}</span>
    <div class="diagram" aria-hidden="true"></div>
    <div class="what"><h2>${title}</h2><p>${why}</p>${step === lineToday() ? '<button data-act="change-line">Change line</button>' : ''}</div><div class="result">${result}</div></li>`;
}

function choices() {
  const saved = store.read('mistakes', []).length;
  const item = (value, name, note) => `<button data-act="pick" data-value="${value}"><b>${name}</b><span>${note}</span></button>`;
  return [
    item('puzzles', 'Puzzles', 'One after another, until you stop'),
    saved ? item('mistakes', 'Saved mistakes', `${saved} to go over`) : '',
    item('game', 'Game', 'Against Stockfish, with the coach'),
  ].join('');
}

export function home(focus = false) {
  active = null;
  refresh();
  closeMode();
  const { title, text, button } = intro();
  const solo = session.steps.length === 1;
  $('home').classList.toggle('solo', solo);
  $('home').classList.toggle('finished', !upNext());
  $('title').textContent = title;
  $('date').textContent = day(session.day, { weekday: 'long', day: 'numeric', month: 'long' });
  $('intro').replaceChildren(...text.filter(Boolean).map((t) => Object.assign(document.createElement('p'), { textContent: t })));
  $('go').innerHTML = button ? `<button class="main" data-act="begin">${button}</button>` : '<button class="plain" data-act="round">Do another round</button>';
  $('plan').innerHTML = session.steps.map(row).join('');
  $('plan').querySelectorAll('.diagram').forEach((el, i) => {
    const { fen, side } = describe(session.steps[i], store);
    Chessground(el, { fen, orientation: colorName[side], viewOnly: true, coordinates: false });
  });
  $('choices').innerHTML = choices();
  const done = store.read('done', []);
  $('home-map').innerHTML = routes({ done, next: suggested() });
  $('map-note').textContent = lineToday() ? 'Pick a line to make it today’s line and start it.' : 'Pick any line to learn or replay it.';
  $('learned').textContent = `${done.length} of ${lessons.length} learned`;
  if (focus) $('title').focus({ preventScroll: true });
}

function pick(value) {
  const [kind, id] = value.split(':');
  if (active?.kind === kind && active.id === id && active.status === 'todo') return openMode(modeOf[kind]);
  // Choosing a line changes today's lesson. The rest of the plan stays as it is.
  if (kind === 'lesson' && lineToday()) {
    const step = lineToday();
    changeLine(step, id);
    step.status = 'todo';
    return run(bringForward(step));
  }
  const inPlan = session.steps.find((s) => s.status === 'todo' && s.kind === kind);
  if (inPlan) return run(bringForward(inPlan));
  // Today's puzzles stay open after the step is done, so the score keeps counting.
  const puzzlesToday = kind === 'puzzles' && session.steps.find((s) => s.kind === kind && s.status === 'done');
  if (puzzlesToday) return run(puzzlesToday);
  const make = {
    lesson: () => lessonStep(id),
    puzzles: () => puzzleStep(store.read('tactics', newTactics)),
    mistakes: () => mistakeStep(store.read('mistakes', []).map((m) => m.fen)),
    game: gameStep,
  };
  run(make[kind]());
}

async function pickLine() {
  const step = lineToday();
  const done = store.read('done', []);
  $('line-options').innerHTML = lessons.map((l) => {
    const notes = [l.id === suggested() && 'Suggested', done.includes(l.id) && 'Learned', l.id === step.id && 'Today’s line'].filter(Boolean).join(', ');
    return `<button class="plain" value="${l.id}" style="--line:${l.color}" ${l.id === step.id ? 'aria-current="true" autofocus' : ''}><b>${l.name}</b>${notes ? ` <small>${notes}</small>` : ''}<span>${l.summary}</span></button>`;
  }).join('');
  const id = await ask('change-line');
  if (!id) return;
  changeLine(step, id);
  if (step.status === 'skipped') step.status = 'todo';
  save();
  home();
  document.querySelector('[data-act="change-line"]').focus({ preventScroll: true });
}

addActions({
  'change-line': pickLine,
  home: () => home(true),
  begin: () => run(upNext()),
  advance,
  pick,
  redo(i) {
    const step = session.steps[i];
    step.status = 'todo';
    run(bringForward(step));
  },
  round() {
    session = buildSession(store);
    save();
    home(true);
  },
  skip() {
    active.status = 'skipped';
    save();
    advance();
  },
  over: () => active.status === 'done' && active.kind !== 'puzzles',
  foot: () => planned(active) && active.status === 'todo' && active.kind !== 'game' ? '<button data-act="skip">Skip this step</button>' : '',
});

// A page left open overnight shows the new day's plan when you return to it.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !active && session.day !== today()) home();
});
