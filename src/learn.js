import { Chess } from 'chess.js';
import { findLesson } from './session.js';
import { routes } from './routes.js';
import { lessons } from './lessons.js';
import { addMode, render, speaker, store, wait } from './ui.js';

// The step itself holds the line, the stage and the move reached, so it can be resumed.
export function addLearn({ flow }) {
  const say = speaker('learn');
  let step, lesson, game, misses, tried, busy;
  let epoch = 0; // Goes up on every restart, so a delayed reply is dropped.

  const finished = () => step.move === lesson.steps.length;
  const expected = () => new Chess(game.fen()).move(lesson.steps[step.move].white);

  function enter() {
    epoch++;
    step = flow.step();
    lesson = findLesson(step.id);
    [game, misses, tried, busy] = [new Chess(), 0, null, false];
    for (const { white, black } of lesson.steps.slice(0, step.move)) {
      game.move(white);
      if (black) game.move(black);
    }
    sayStep();
  }

  function restart(stage) {
    Object.assign(step, { stage, move: 0, helped: false });
    flow.reopen();
    flow.save();
    enter();
    render();
  }

  function sayStep() {
    const guided = step.stage === 'guided';
    if (finished()) {
      if (guided) return say('That is the whole line', '!', 'Now play it again without the arrows. That is the part that makes it stick.');
      if (step.helped) return say('Nearly there', '', 'You needed the arrow at least once. Play it from memory again to complete this line, or move on and meet it another day.');
      store.write('done', [...new Set([...store.read('done', []), lesson.id])]);
      store.write('practised', { ...store.read('practised', {}), [lesson.id]: Date.now() });
      flow.finish('From memory');
      return say('Line complete', '!', `You played all ${lesson.steps.length} moves of “${lesson.name}” from memory.`);
    }
    const { white, why } = lesson.steps[step.move];
    if (guided) {
      const how = step.move || store.read('done', []).length ? '' : 'Drag the pawn along the arrow, or click the pawn and then the square.';
      return say(`Play ${white}`, '', why, how);
    }
    const previous = lesson.steps[step.move - 1];
    say(previous ? 'Your move' : 'Now from memory', '', previous ? `Black answered ${previous.white} with ${previous.black}.` : `Play the first move of “${lesson.name}”.`);
  }

  async function move(played) {
    const want = expected();
    const { white, why, black } = lesson.steps[step.move];
    if (played.from !== want.from || played.to !== want.to) {
      misses++;
      tried = played;
      const { san } = new Chess(game.fen()).move(played);
      if (step.stage === 'guided') say(`${san} is not in this line`, '?', `The piece is back where it was. Follow the blue arrow and play ${white}.`, why);
      else if (misses === 1) say(`${san} is not in this line`, '?', 'It may be playable, but the line goes another way. The piece is back where it was, so try once more.');
      else {
        step.helped = true;
        flow.save();
        say(`The move is ${white}`, '', why, 'Play it along the blue arrow to go on.');
      }
      return render();
    }
    game.move(played);
    [busy, tried] = [true, null];
    render();
    const mine = epoch;
    if (black) {
      await wait(500);
      if (mine !== epoch) return;
      game.move(black);
    }
    [misses, busy] = [0, false];
    step.move++;
    flow.save();
    sayStep();
    render();
  }

  function controls() {
    if (!finished()) return '';
    if (step.stage === 'guided') return '<button class="main" data-act="stage" data-value="memory">Play it from memory</button>';
    if (step.status === 'done') return `${flow.nextButton()}<button class="plain" data-act="continue">Play a game from here</button>`;
    return '<button class="main" data-act="stage" data-value="memory">Play it from memory again</button><button class="plain" data-act="settle">Move on</button>';
  }

  addMode('learn', {
    enter,
    controls,
    move,
    place: () => finished() ? 'End of the line' : `${step.stage === 'guided' ? 'With arrows' : 'From memory'}, move ${step.move + 1} of ${lesson.steps.length}`,
    map(cursor) {
      const done = store.read('done', []);
      const viewing = cursor === null ? -1 : Math.floor((cursor - 1) / 2);
      return {
        note: `${done.length} of ${lessons.length} learned`,
        html: routes({ done, next: flow.suggested(), at: { lesson, move: step.move, memory: step.stage === 'memory' && !finished(), viewing } }),
      };
    },
    stops: () => [
      { fen: new Chess().fen(), title: 'Starting position', text: [] },
      ...game.history({ verbose: true }).map((m, i) => ({
        fen: m.after, last: [m.from, m.to], san: m.san, color: m.color, no: Math.floor(i / 2) + 1,
        title: `${m.color === 'w' ? 'You' : 'Black'} played ${m.san}`, text: m.color === 'w' ? [lesson.steps[i / 2].why] : [],
      })),
    ],
    foot: () => finished() ? '' : step.stage === 'memory'
      ? '<button data-act="stage" data-value="guided">Show me with arrows</button>'
      : '<button data-act="stage" data-value="memory">Play from memory</button>',
    board() {
      const canMove = !busy && !finished();
      const arrow = canMove && (step.stage === 'guided' || misses > 1);
      return {
        game, side: 'w', canMove,
        marks: [tried && { from: tried.from, to: tried.to, brush: 'red' }, arrow && { ...expected(), brush: 'blue' }].filter(Boolean),
      };
    },
    actions: {
      stage: restart,
      settle() {
        flow.finish('With some help');
        flow.advance();
      },
      continue: () => flow.playFrom(game.history()),
    },
  });
}
