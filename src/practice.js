import { Chess } from 'chess.js';
import { review, toMove } from './coach.js';
import { dueMistakes, newTactics, pickPuzzle, ratePuzzle, reviewMistake } from './level.js';
import puzzles from './puzzles.json';
import { themes } from './themes.js';
import { addMode, render, speaker, store, wait } from './ui.js';

// One exercise at a time: a mistake from your own games when one is due, otherwise a puzzle.
export function addPractice({ engine }) {
  const say = speaker('practice');
  const tactics = () => store.read('tactics', newTactics);
  const mistakes = () => store.read('mistakes', []);

  // phase: lead | yours | checking | wrong | done
  let item = null, game = new Chess(), phase = 'done';
  let turn = 0;          // Puzzles: index of the next move in the solution.
  let answer = null;     // Mistakes: the engine's best line, as a promise.
  let missed = false, marks = [];
  let ahead = [];        // Mistakes the player asked to practise before their day.
  let epoch = 0;

  const isPuzzle = () => item.kind === 'puzzle';

  async function next() {
    const mine = ++epoch;
    const list = mistakes();
    const waiting = list.find((m) => ahead.includes(m.fen)) ?? dueMistakes(list, Date.now())[0];
    [turn, missed, marks, phase] = [0, false, [], 'lead'];
    let lead;
    if (waiting) {
      item = { kind: 'mistake', mistake: waiting, side: waiting.fen.split(' ')[1] };
      game = new Chess(waiting.lead?.fen ?? waiting.fen);
      lead = waiting.lead?.move;
      answer = engine.analyse(waiting.fen);
      say('From your game', `Last time you played ${waiting.played}. ${waiting.text}`, 'What would you play this time?');
    } else {
      const puzzle = pickPuzzle(tactics(), puzzles);
      item = { kind: 'puzzle', puzzle, side: 'w', solution: puzzle.moves.split(' ') };
      game = new Chess(puzzle.fen);
      lead = item.solution[turn++];
      say('Your move', 'This comes from a real London game. Find the strongest move for White.');
    }
    render();
    if (lead) {
      await wait(700);
      if (mine !== epoch) return;
      game.move(toMove(lead));
    }
    phase = 'yours';
    render();
  }

  // The first miss, hint or solve decides the result. Later tries are for learning.
  function record(solved) {
    if (missed) return '';
    if (!solved) missed = true;
    if (!isPuzzle()) {
      const list = mistakes();
      const current = list.find((m) => m.fen === item.mistake.fen);
      ahead = ahead.filter((fen) => fen !== item.mistake.fen);
      if (current) store.write('mistakes', reviewMistake(list, current, solved, Date.now()));
      return '';
    }
    const old = tactics();
    const now = ratePuzzle(old, item.puzzle, solved);
    store.write('tactics', now);
    return `Your puzzle rating went from ${old.rating} to ${now.rating}.`;
  }

  async function movePuzzle(played) {
    const want = toMove(item.solution[turn]);
    const trial = new Chess(game.fen());
    trial.move(played);
    const right = trial.isCheckmate() || (played.from === want.from && played.to === want.to && (played.promotion ?? 'q') === (want.promotion ?? played.promotion ?? 'q'));
    if (!right) {
      const change = record(false);
      say('Not that one', 'There is something stronger. Look at every check and every capture.', change);
      marks = [];
      return render();
    }
    game.move(played);
    marks = [];
    turn++;
    if (trial.isCheckmate() || turn === item.solution.length) {
      phase = 'done';
      const change = record(true);
      const [name, lesson] = themes[item.puzzle.theme];
      say(name, lesson, change);
      return render();
    }
    phase = 'lead';
    say('Yes, keep going', 'There is more to find.');
    render();
    const mine = epoch;
    await wait(500);
    if (mine !== epoch) return;
    game.move(toMove(item.solution[turn++]));
    phase = 'yours';
    render();
  }

  async function moveMistake(played) {
    const { fen, played: oldMove, text } = item.mistake;
    const { san } = game.move(played);
    phase = 'checking';
    marks = [];
    const mine = epoch;
    render();
    const [best] = await answer;
    const after = game.isGameOver() ? null : (await engine.analyse(game.fen()))[0];
    if (mine !== epoch) return;
    const result = review(fen, played, best, after);
    if (san === oldMove || result.verdict === 'mistake') {
      record(false);
      phase = 'wrong';
      if (result.threat) marks = [{ ...result.threat, brush: 'red' }];
      say(san === oldMove ? 'The same move again' : 'Not yet', san === oldMove ? text : result.text, 'This one will come back tomorrow.');
    } else {
      record(true);
      phase = 'done';
      say(missed ? 'That works' : 'You fixed it', result.text, result.better);
    }
    render();
  }

  async function best() {
    if (isPuzzle()) return toMove(item.solution[turn]);
    return toMove((await answer)[0].pv[0]);
  }

  async function help(show) {
    const mine = epoch;
    const move = await best();
    if (mine !== epoch || phase !== 'yours') return;
    const change = record(false);
    const { san } = new Chess(game.fen()).move(move);
    marks = [{ from: move.from, to: show ? move.to : undefined, brush: 'blue' }];
    if (show) say(`The move is ${san}`, 'Play it to see how it works.', change);
    else say('Use this piece', 'Find where it should go.', change);
    render();
  }

  function mistakeNote() {
    const list = mistakes();
    const due = dueMistakes(list, Date.now()).length;
    if (!list.length) return '<p class="note"><b>Your own mistakes.</b> When the coach stops you in a game, the position is saved here for another day.</p>';
    const later = list.length - due;
    return `<p class="note"><b>Your own mistakes.</b> ${due} to practice today, ${later} later.</p>
      ${later && !ahead.length ? '<div class="actions"><button class="plain" data-act="ahead">Practice them all now</button></div>' : ''}`;
  }

  addMode('practice', {
    color: () => '#6a2c91',
    enter: () => item || next(),
    move: (played) => (isPuzzle() ? movePuzzle(played) : moveMistake(played)),
    board: () => ({ game, side: item.side, canMove: phase === 'yours', marks }),
    controls() {
      const off = phase === 'yours' ? '' : 'disabled';
      const buttons = phase === 'done' ? '<button class="main" data-act="next">Next</button>'
        : phase === 'wrong' ? '<button class="main" data-act="retry">Try again</button>'
        : `<button class="plain" data-act="hint" ${off}>Hint</button><button class="plain" data-act="answer" ${off}>Show the move</button>`;
      return `<div class="actions">${buttons}</div>
        <p class="note"><b>Puzzle rating ${tactics().rating}.</b> Each puzzle is chosen to fit it.</p>
        ${mistakeNote()}`;
    },
    actions: {
      next,
      hint: () => help(false),
      answer: () => help(true),
      retry() {
        game.undo();
        phase = 'yours';
        marks = [];
        say('Try again', 'Check what your opponent can do after your move.');
        render();
      },
      ahead() {
        ahead = mistakes().map((m) => m.fen);
        next();
      },
    },
  });
  return { failed: () => say('The coach could not start', 'Reload the page, or open it in a current version of Chrome, Edge or Firefox.') };
}
