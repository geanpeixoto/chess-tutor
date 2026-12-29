import { Chess } from 'chess.js';
import { pickReply, review, score, toMove, winChance } from './coach.js';
import { addMistake, FIRST_STRENGTH, nextStrength, STRENGTHS } from './level.js';
import { loadGame } from './session.js';
import { $, addMode, ask, render, speaker, store, wait } from './ui.js';

const LOST = 0.1; // Leaving a game with a lower chance than this counts as a loss.
const OLD_LEVELS = { gentle: 2, casual: 4, steady: 6, strong: 8 };

export function addPlay({ engine, flow }) {
  const say = speaker('play');
  // phase: yours | checking | mistake | theirs | over
  let game = new Chess(), side = 'w', phase = 'yours', ready = false;
  let hint = null, before = null, result = null;
  // helps: hints and moves taken back. chance: yours after your last move. rated: already moved the strength.
  let helps = 0, chance = 0.5, rated = false;
  // strength: your level, suggested for each new game. opponent: the level of this game.
  let strength = store.read('strength', OLD_LEVELS[store.read('game', {}).level] ?? FIRST_STRENGTH);
  let opponent = strength;
  let earlier = 0.5; // Your chance before the last move.
  let lastWord = null; // The coach's view of your move, kept on screen with the reply.
  let epoch = 0; // Goes up whenever the position changes, so late engine answers are dropped.

  const state = () => ({ pgn: game.pgn(), side, opponent, helps, chance, rated, record: say.book() });
  const save = () => store.write('game', state());
  const count = () => Math.ceil(game.history().length / 2);
  const live = () => game.history().length > 0 && !game.isGameOver();
  // Leaving now would count as a loss. A mistake still on the board is taken back first, so it does not count.
  const losing = () => live() && !rated && (phase === 'mistake' ? earlier : chance) < LOST;
  const aside = () => loadGame(store.read('aside', null));

  // Restores a saved game. Returns false when there is nothing to carry on.
  function load(saved) {
    const found = loadGame(saved);
    if (!found) return false;
    ({ game, side, opponent = strength, helps = 0, chance = 0.5, rated = false } = found);
    say.open(found.record);
    const last = game.history().at(-1);
    say.quiet('Carry on your game', '', game.turn() === side ? `You have ${side === 'w' ? 'White' : 'Black'}. The last move was ${last}, and now it is your turn.` : 'Your opponent is to move.');
    return true;
  }

  function enter({ moves } = {}) {
    if (moves) start(moves, 'w');
    else if (ready && live()) return; // Still in memory, perhaps with the coach waiting for an answer.
    else if (load(store.read('game', null))) nextTurn();
    else if (load(store.read('aside', null))) {
      store.write('aside', null);
      nextTurn();
    } else {
      // A new game without a move yet keeps the opponent you chose. A finished game is always rated.
      const last = store.read('game', {});
      start([], 'w', last.rated ? strength : last.opponent);
    }
    ready = true;
  }

  // The chance goes back too, or a blunder you took back would count as a lost game later.
  function undoMistake() {
    game.undo();
    chance = earlier;
    phase = 'yours';
  }

  // An unfinished game is kept, never dropped.
  function putAside() {
    if (live()) store.write('aside', state());
  }

  function setStrength(next) {
    strength = next;
    store.write('strength', strength);
  }

  // Each game moves the strength once. Returns a sentence about what changed.
  function rate(outcome) {
    if (rated) return '';
    rated = true;
    const old = strength;
    setStrength(nextStrength(strength, opponent, outcome, helps));
    if (strength !== old) return `Your level is now ${strength + 1} of ${STRENGTHS.length}, ${strength > old ? 'up' : 'down'} from ${old + 1}.`;
    if (outcome !== 'win' || strength === STRENGTHS.length - 1) return '';
    return opponent < strength ? `Your level stays at ${strength + 1}, because this opponent was easier.` : 'Win with fewer hints and moves taken back to raise your level.';
  }

  function start(moves, nextSide, nextOpponent) {
    if (phase === 'mistake') undoMistake();
    const change = losing() ? rate('loss') : '';
    putAside();
    const kept = live();
    say.open();
    flow.reopen();
    game = new Chess();
    moves.forEach((m) => game.move(m));
    [side, opponent, helps, chance, rated] = [nextSide, nextOpponent ?? strength, 0, 0.5, false];
    const advice = moves.length ? 'You are out of the line now. Look for the plans you learned.'
      : side === 'w' ? 'You have White. For the London, start with d4 and then Bf4.'
      : 'You have Black. Take space in the center, develop your pieces and castle.';
    say('New game', '', advice, kept ? 'Your other game is put aside. You can switch back to it below.' : '', change.replace('Your', 'You were losing the last game, so your'));
    nextTurn();
  }

  function nextTurn() {
    epoch++;
    hint = result = null;
    if (game.isGameOver()) {
      phase = 'over';
      sayResult();
      flow.finish(!game.isCheckmate() ? 'Draw' : game.turn() === side ? 'Lost' : 'Won');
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
      ? say('Checkmate, you lost', '', 'Take back a few moves and look for where your king could have been safer.', rate('loss'))
      : say('Checkmate, you won', '!', rate('win'));
    say('Draw', '', game.isStalemate() ? 'Stalemate: the side to move has no legal move and is not in check.'
      : game.isThreefoldRepetition() ? 'The same position came up three times.'
      : game.isInsufficientMaterial() ? 'Neither side has enough pieces left to checkmate.' : 'Fifty moves passed without a capture or pawn move.', rate('draw'));
  }

  async function reply() {
    const mine = epoch;
    const spread = STRENGTHS[opponent];
    const lines = spread ? game.moves().length : 1;
    const [found] = await Promise.all([engine.analyse(game.fen(), { depth: spread ? 8 : 13, lines }), wait(600)]);
    if (mine !== epoch) return;
    const { san } = game.move(toMove(pickReply(found, spread)));
    const name = side === 'w' ? 'Black' : 'White';
    say.quiet('Your move', '', `${name} ${lastWord ? 'answered' : 'played'} ${san}. What does it threaten?`, lastWord && { now: `Your last move: ${lastWord[0].toLowerCase()}. ${lastWord.slice(2).filter(Boolean).join(' ')}` });
    lastWord = null;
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
    earlier = chance;
    if (after) chance = winChance(-score(after));
    if (result.verdict === 'mistake') {
      phase = 'mistake';
      remember();
      say(`${game.history().at(-1)} is a mistake`, '??', result.text, { now: 'Take it back and find something better. The position is saved, and comes back in tomorrow’s plan.' });
      return render();
    }
    lastWord = [...{ best: ['Best move', '!'], good: ['Good move', ''], shaky: ['Careful', '?!'] }[result.verdict], result.text, result.better];
    (result.verdict === 'shaky' ? say : say.brief)(...lastWord);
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

  function offerLevels() {
    const suggested = losing() ? nextStrength(strength, opponent, 'loss', helps) : strength;
    $('levels').innerHTML = STRENGTHS.map((_, i) => `<label ${i === suggested ? 'class="suggested"' : ''}><input type="radio" name="level" value="${i}" aria-label="Level ${i + 1}${i === suggested ? ', suggested for you' : ''}" ${i === suggested ? 'checked' : ''}>${i + 1}</label>`).join('');
  }
  const chosenLevel = () => Number($('levels').querySelector(':checked').value);

  async function newGame() {
    const other = aside();
    $('new-title').textContent = live() ? 'Put this game aside?' : 'Start a new game';
    $('new-text').textContent = !live() ? 'Choose an opponent and your side.'
      : `You are ${count() === 1 ? 'one move' : `${count()} moves`} into this game. It is kept, and you can switch back to it.${other ? ' It replaces the game you put aside earlier, which will be lost.' : ''}`;
    $('new-stay').textContent = live() ? 'Keep playing this game' : 'Cancel';
    offerLevels();
    const color = await ask('new-game');
    if (!color) return;
    start([], color, chosenLevel());
    $('say').focus({ preventScroll: true });
  }

  addMode('play', {
    engine: true,
    trays: true,
    enter,
    move,
    board: () => ({
      game,
      side,
      canMove: phase === 'yours',
      marks: hint ? [{ ...hint, brush: 'blue' }] : phase === 'mistake' && result.threat ? [{ ...result.threat, brush: 'red' }] : [],
    }),
    busy: () => phase === 'checking' ? 'The coach is checking your move' : phase === 'theirs' ? `${side === 'w' ? 'Black' : 'White'} is thinking` : '',
    place: () => `You have ${side === 'w' ? 'White' : 'Black'}, opponent level ${opponent + 1} of ${STRENGTHS.length}`,
    controls() {
      if (phase === 'mistake') return `<button class="main" data-act="takeback">Take it back</button>
        <button class="plain" data-act="reveal">Show a better move</button><button class="plain" data-act="keep">Keep it</button>`;
      const canTakeBack = game.history().length > (side === 'w' ? 0 : 1) && (phase === 'yours' || phase === 'over');
      const back = `<button class="plain" data-act="takeback" ${canTakeBack ? '' : 'disabled'}>Take back a move</button>`;
      return phase === 'over' ? `${flow.nextButton()}${back}` : `<button class="plain" data-act="hint" ${phase === 'yours' ? '' : 'disabled'}>Hint</button>${back}`;
    },
    foot: () => `<button data-act="new">New game</button>${aside() ? '<button data-act="swap">Back to the other game</button>' : ''}
      ${phase === 'over' ? '' : '<button data-act="stop">Stop here and save the game</button>'}`,
    actions: {
      new: newGame,
      swap() {
        const other = store.read('aside', null);
        store.write('aside', null);
        if (phase === 'mistake') undoMistake();
        putAside();
        load(other);
        flow.reopen();
        nextTurn();
      },
      stop() {
        const moves = phase === 'mistake' ? Math.ceil((game.history().length - 1) / 2) : count();
        flow.finish(moves ? `Saved at move ${moves}` : 'Not started');
        flow.advance();
      },
      keep() {
        say('Playing on', '', 'Stay alert for the threat you just allowed.');
        nextTurn();
      },
      reveal() {
        helps++;
        say(`${game.history().at(-1)} is a mistake`, '??', `${result.text} ${result.better}`, { now: 'Take your move back to try it.' });
      },
      takeback() {
        helps++;
        if (phase === 'mistake') undoMistake();
        else {
          do game.undo(); while (game.turn() !== side);
          chance = 0.5;
        }
        flow.reopen();
        say.quiet('Your move', '', 'The move is taken back. Before you move, check what your opponent is threatening.');
        nextTurn();
      },
      async hint() {
        const mine = epoch;
        const [best] = await before;
        if (mine !== epoch) return;
        helps++;
        hint = toMove(best.pv[0]);
        const found = new Chess(game.fen()).move(hint);
        say(`Try ${found.san}`, '', found.captured ? 'There is something to take.' : 'This is the move I would play here.');
        save();
        render();
      },
    },
  });
}
