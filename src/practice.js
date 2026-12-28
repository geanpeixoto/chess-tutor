import { Chess } from 'chess.js';
import { review, toMove } from './coach.js';
import { newTactics, pickPuzzle, ratePuzzle, reviewMistake } from './level.js';
import puzzles from './puzzles.json' with { type: 'json' };
import { findPuzzle } from './session.js';
import { themes } from './themes.js';
import { addMode, render, speaker, store, wait } from './ui.js';

// Works through one step of the session: puzzles until the player stops, or positions where the coach stopped you.
export function addPractice({ engine, flow }) {
  const say = speaker('practice');
  const tactics = () => store.read('tactics', newTactics);
  const mistakes = () => store.read('mistakes', []);

  // phase: lead | yours | checking | wrong | done
  let step = null, item = null, game = new Chess(), phase = 'done';
  let turn = 0;          // Puzzles: index of the next move in the solution.
  let answer = null;     // Mistakes: the engine's best line, as a promise.
  let marks = [];
  let epoch = 0;

  const isPuzzle = () => step.kind === 'puzzles';
  const total = () => step.fens.length;

  const chapter = () => isPuzzle() ? `Puzzle ${step.at + 1}` : `Mistake${total() > 1 ? ` ${step.at + 1} of ${total()}` : ''}`;

  function enter() {
    if (step === flow.step() && phase !== 'done') return;
    step = flow.step();
    say.open();
    next();
  }

  async function next() {
    const mine = ++epoch;
    [turn, marks, phase] = [0, [], 'lead'];
    let lead;
    if (isPuzzle()) {
      step.puzzle ??= pickPuzzle(tactics(), puzzles).id; // Older versions saved no puzzle between two of a set.
      const puzzle = findPuzzle(step.puzzle);
      item = { puzzle, side: 'w', solution: puzzle.moves.split(' ') };
      game = new Chess(puzzle.fen);
      lead = item.solution[turn++];
      say.chapter(chapter());
      say.quiet('Find White’s best move', '', 'This comes from a real London game. Look at every check and every capture first.');
    } else {
      const mistake = mistakes().find((m) => m.fen === step.fens[step.at]);
      if (!mistake) return complete('');
      item = { mistake, side: mistake.fen.split(' ')[1] };
      game = new Chess(mistake.lead?.fen ?? mistake.fen);
      lead = mistake.lead?.move;
      answer = engine.analyse(mistake.fen);
      say.chapter(chapter());
      say.quiet('Find a better move', '', `Last time you played ${mistake.played}. ${mistake.text}`, 'What would you play this time?');
    }
    flow.save();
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
    if (step.missed) return '';
    if (solved) step.good++;
    else step.missed = true;
    flow.save();
    if (!isPuzzle()) {
      const list = mistakes();
      const current = list.find((m) => m.fen === item.mistake.fen);
      if (current) store.write('mistakes', reviewMistake(list, current, solved, Date.now()));
      return '';
    }
    const old = tactics();
    const now = ratePuzzle(old, item.puzzle, solved);
    store.write('tactics', now);
    return `Your puzzle rating went from ${old.rating} to ${now.rating}.`;
  }

  // Closes this exercise. The step is done after the last mistake, or after the first puzzle.
  function complete() {
    phase = 'done';
    Object.assign(step, { at: step.at + 1, missed: false });
    if (isPuzzle()) {
      step.puzzle = pickPuzzle(tactics(), puzzles).id;
      return flow.finish(`${step.good} of ${step.at} solved`);
    }
    if (step.at < total()) return flow.save();
    flow.finish(total() > 1 ? `${step.good} of ${total()} first time`
      : step.good ? 'Fixed' : 'Fixed with help');
  }

  async function movePuzzle(played) {
    const want = toMove(item.solution[turn]);
    const trial = new Chess(game.fen());
    const { san } = trial.move(played);
    const right = trial.isCheckmate() || (played.from === want.from && played.to === want.to && (played.promotion ?? 'q') === (want.promotion ?? played.promotion ?? 'q'));
    if (!right) {
      const change = record(false);
      say(`${san} is not the best`, '?', { now: 'The piece is back where it was. Look at every check and every capture, then try again.' }, change);
      marks = [{ from: played.from, to: played.to, brush: 'red' }];
      return render();
    }
    game.move(played);
    marks = [];
    turn++;
    if (trial.isCheckmate() || turn === item.solution.length) {
      const change = record(true);
      const [name, lesson] = themes[item.puzzle.theme];
      complete();
      say(name, '!', lesson, change);
      return render();
    }
    phase = 'lead';
    say.quiet('Yes, keep going', '!', 'There is more to find.');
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
      say(san === oldMove ? `${san} is the same mistake` : `${san} has a problem too`, '??', san === oldMove ? text : result.text, { now: 'Try again now. The position also comes back tomorrow.' });
    } else {
      const first = !step.missed;
      record(true);
      complete();
      say(first ? 'You fixed it' : 'That works', '!', result.text, result.better);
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
    if (show) say(`The move is ${san}`, '', 'Play it along the blue arrow to see how it works.', change);
    else say('Use the circled piece', '', 'Find where it should go.', change);
    render();
  }

  addMode('practice', {
    engine: true,
    enter,
    move: (played) => (isPuzzle() ? movePuzzle(played) : moveMistake(played)),
    board: () => ({ game, side: item.side, canMove: phase === 'yours', marks }),
    busy: () => phase === 'checking' ? 'The coach is checking your move' : '',
    place: () => {
      const shown = step.at + (phase === 'done' ? 0 : 1);
      if (isPuzzle()) return `London puzzle ${shown}`;
      const name = 'Your own mistake';
      return total() > 1 ? `${name}, ${Math.min(total(), shown)} of ${total()}` : name;
    },
    controls() {
      if (isPuzzle() && phase === 'done') return `<p class="tally">${step.result}</p><button class="main" data-act="next">Next puzzle</button>${flow.nextButton('plain')}`;
      if (step.status === 'done' && !isPuzzle()) return `<p class="tally">${step.result}</p>${flow.nextButton()}`;
      const name = isPuzzle() ? 'Puzzle' : 'Mistake';
      if (phase === 'done') return `<button class="main" data-act="next">Next ${name.toLowerCase()}</button>`;
      if (phase === 'wrong') return `<button class="main" data-act="retry">Try again</button>`;
      const off = phase === 'yours' ? '' : 'disabled';
      return `<button class="plain" data-act="hint" ${off}>Hint</button><button class="plain" data-act="answer" ${off}>Show the move</button>`;
    },
    foot: () => isPuzzle() && step.status === 'done' && phase !== 'done' ? '<button data-act="advance">Stop puzzles</button>' : '',
    actions: {
      next,
      hint: () => help(false),
      answer: () => help(true),
      retry() {
        game.undo();
        phase = 'yours';
        marks = [];
        say.quiet('Try again', '', 'Before you move, check what your opponent can do after it.');
        render();
      },
    },
  });
}
