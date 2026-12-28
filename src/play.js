import { Chess } from 'chess.js';
import { pickReply, review, score, toMove, winChance } from './coach.js';
import { addMistake, FIRST_STRENGTH, nextStrength, STRENGTHS } from './level.js';
import { addMode, open, render, speaker, store, wait } from './ui.js';

const LOST = 0.1; // Leaving a game with a lower chance than this counts as a loss.
const OLD_LEVELS = { gentle: 2, casual: 4, steady: 6, strong: 8 };

export function addPlay({ engine }) {
  const say = speaker('play');
  // phase: yours | checking | mistake | theirs | over
  let game = new Chess(), side = 'w', phase = 'yours';
  let hint = null, before = null, result = null;
  // helps: hints and moves taken back. chance: yours after your last move. rated: already moved the strength.
  let helps = 0, chance = 0.5, rated = false;
  let strength = store.read('strength', OLD_LEVELS[store.read('game', {}).level] ?? FIRST_STRENGTH);
  let epoch = 0; // Goes up whenever the position changes, so late engine answers are dropped.

  const save = () => store.write('game', { pgn: game.pgn(), side, helps, chance, rated });

  function setStrength(next) {
    strength = next;
    store.write('strength', strength);
  }

  // Each game moves the strength once. Returns a sentence about what changed.
  function rate(outcome) {
    if (rated) return '';
    rated = true;
    const old = strength;
    setStrength(nextStrength(strength, outcome, helps));
    if (strength > old) return `The next opponent will be stronger: level ${strength + 1} of ${STRENGTHS.length}.`;
    if (strength < old) return `The next opponent will be easier: level ${strength + 1} of ${STRENGTHS.length}.`;
    return outcome === 'win' && strength < STRENGTHS.length - 1 ? 'Win with fewer hints and moves taken back to face a stronger opponent.' : '';
  }

  function start(moves, nextSide) {
    const change = !rated && chance < LOST && phase !== 'over' ? rate('loss') : '';
    game = new Chess();
    moves.forEach((m) => game.move(m));
    [side, helps, chance, rated] = [nextSide, 0, 0.5, false];
    const advice = moves.length ? 'You are out of the lesson now. Look for the plans you learned.'
      : side === 'w' ? 'You have White. For the London, start with d4 and then Bf4.'
      : 'You have Black. Take space in the center, develop your pieces and castle.';
    say('New game', advice, change.replace('The next', 'You were losing the last game, so this'));
    nextTurn();
  }

  function nextTurn() {
    epoch++;
    hint = result = null;
    if (game.isGameOver()) {
      phase = 'over';
      sayResult();
    } else if (game.turn() === side) {
      phase = 'yours';
      before = engine.analyse(game.fen()); // Ready by the time you move.
    } else {
      phase = 'theirs';
      reply();
    }
    save();
    render();
  }

  function sayResult() {
    if (game.isCheckmate()) return game.turn() === side
      ? say('Checkmate, you lost', 'Take back a few moves and look for where your king could have been safer.', rate('loss'))
      : say('Checkmate, you won', 'Well played.', rate('win'));
    say('Draw', game.isStalemate() ? 'Stalemate: the side to move has no legal move and is not in check.'
      : game.isThreefoldRepetition() ? 'The same position came up three times.'
      : game.isInsufficientMaterial() ? 'Neither side has enough pieces left to checkmate.' : 'Fifty moves passed without a capture or pawn move.', rate('draw'));
  }

  async function reply() {
    const mine = epoch;
    const spread = STRENGTHS[strength];
    const lines = spread ? game.moves().length : 1;
    const [found] = await Promise.all([engine.analyse(game.fen(), { depth: spread ? 8 : 13, lines }), wait(600)]);
    if (mine !== epoch) return;
    game.move(toMove(pickReply(found, spread)));
    nextTurn();
  }

  async function move(played) {
    const fen = game.fen();
    game.move(played);
    phase = 'checking';
    hint = null;
    const mine = ++epoch;
    render();
    const [best] = await before;
    const after = game.isGameOver() ? null : (await engine.analyse(game.fen()))[0];
    if (mine !== epoch) return;
    result = review(fen, played, best, after);
    if (after) chance = winChance(-score(after));
    if (result.verdict === 'mistake') {
      phase = 'mistake';
      remember();
      say('Wait, look again', result.text, 'Take it back and find something better, or keep it and play on. This position is saved for practice.');
      return render();
    }
    say({ best: 'Best move', good: 'Good move', shaky: 'Careful' }[result.verdict], result.text, result.better);
    nextTurn();
  }

  function remember() {
    const moves = game.history({ verbose: true });
    const [wrong, lead] = [moves.at(-1), moves.at(-2)];
    store.write('mistakes', addMistake(store.read('mistakes', []), {
      fen: wrong.before,
      lead: lead && { fen: lead.before, move: lead.lan },
      played: wrong.san,
      text: result.text,
    }, Date.now()));
  }

  addMode('play', {
    color: () => '#17224d',
    move,
    board: () => ({
      game,
      side,
      canMove: phase === 'yours',
      marks: hint ? [{ ...hint, brush: 'blue' }] : phase === 'mistake' && result.threat ? [{ ...result.threat, brush: 'red' }] : [],
    }),
    controls() {
      const moves = game.history();
      const canTakeBack = moves.length > (side === 'w' ? 0 : 1) && (phase === 'yours' || phase === 'over');
      const buttons = phase === 'mistake'
        ? `<button class="main" data-act="takeback">Take it back</button>
           <button class="plain" data-act="reveal">Show the better move</button>
           <button class="plain" data-act="keep">Keep it</button>`
        : `<button class="plain" data-act="hint" ${phase === 'yours' ? '' : 'disabled'}>Hint</button>
           <button class="plain" data-act="takeback" ${canTakeBack ? '' : 'disabled'}>Take back</button>`;
      const rows = [];
      for (let i = 0; i < moves.length; i += 2) rows.push(`<li>${moves[i]} ${moves[i + 1] ?? ''}</li>`);
      return `<div class="actions">${buttons}</div>
        ${rows.length ? `<ol class="moves" aria-label="Moves played" tabindex="0">${rows.join('')}</ol>` : ''}
        <p class="note"><b>Opponent level ${strength + 1} of ${STRENGTHS.length}.</b> It changes with your results.</p>
        <div class="actions"><button class="plain" data-act="new" data-value="w">New game as White</button>
        <button class="plain" data-act="new" data-value="b">New game as Black</button></div>`;
    },
    actions: {
      new: (color) => start([], color),
      keep() {
        say('Playing on', 'Stay alert for the threat you just allowed.');
        nextTurn();
      },
      reveal() {
        helps++;
        say('Wait, look again', result.better, 'Take it back to try it.');
      },
      takeback() {
        helps++;
        if (phase === 'mistake') game.undo();
        else do game.undo(); while (game.turn() !== side);
        say('Your move', 'Before you move, check what your opponent is threatening.');
        nextTurn();
      },
      async hint() {
        const mine = epoch;
        const [best] = await before;
        if (mine !== epoch) return;
        helps++;
        hint = toMove(best.pv[0]);
        const found = new Chess(game.fen()).move(hint);
        say(`Try ${found.san}`, found.captured ? 'There is something to take.' : 'This is the move I would play here.');
        save();
        render();
      },
    },
  });

  const saved = store.read('game', null);
  if (saved) {
    try {
      game.loadPgn(saved.pgn);
      ({ side, helps = 0, chance = 0.5, rated = false } = saved);
    } catch { game = new Chess(); }
  }
  say('Your game', side === 'w' ? 'You have White. For the London, start with d4 and then Bf4.' : 'You have Black.');
  return {
    resume: nextTurn,
    playOn(moves) {
      start(moves, 'w');
      open('play');
    },
    failed: () => say('The coach could not start', 'Reload the page, or open it in a current version of Chrome, Edge or Firefox.'),
  };
}
