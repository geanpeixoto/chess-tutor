import { Chess } from 'chess.js';
import { lessons } from './lessons.js';
import { addMode, render, speaker, store, wait } from './ui.js';

export function addLearn({ playOn }) {
  const say = speaker('learn');
  let lesson, stage, step, misses, helped, busy, game;
  let epoch = 0; // Goes up on every restart, so a delayed reply is dropped.

  const finished = () => step === lesson.steps.length;
  const expected = () => new Chess(game.fen()).move(lesson.steps[step].white);

  function start(nextLesson, nextStage) {
    epoch++;
    [lesson, stage, step, misses, helped, busy, game] = [nextLesson, nextStage, 0, 0, false, false, new Chess()];
    sayStep();
  }

  function sayStep() {
    if (finished()) {
      if (stage === 'guided') return say('End of the line', 'Now play it again without the arrows. That is the part that makes it stick.');
      if (helped) return say('Nearly there', 'You needed the arrow at least once. Play it from memory again to complete this line.');
      store.write('done', [...new Set([...store.read('done', []), lesson.id])]);
      return say('Line complete', 'You played it all from memory. Try carrying on from this position against the coach.');
    }
    if (stage === 'guided') return say(`Play ${lesson.steps[step].white}`, lesson.steps[step].why);
    const previous = lesson.steps[step - 1];
    say('Your move', previous ? `Black answered ${previous.white} with ${previous.black}.` : 'Play the line from memory.');
  }

  async function move(played) {
    const want = expected();
    const { white, why, black } = lesson.steps[step];
    if (played.from !== want.from || played.to !== want.to) {
      misses++;
      if (stage === 'guided') say(`Play ${white}`, 'That is not the move in this line. Follow the arrow.', why);
      else if (misses === 1) say('Not that one', 'It may be playable, but it is not in this line. Try once more.');
      else {
        helped = true;
        say(`It was ${white}`, why);
      }
      return render();
    }
    game.move(played);
    busy = true;
    render();
    const mine = epoch;
    if (black) {
      await wait(500);
      if (mine !== epoch) return;
      game.move(black);
    }
    [step, misses, busy] = [step + 1, 0, false];
    sayStep();
    render();
  }

  function controls() {
    const done = store.read('done', []);
    const other = stage === 'guided' ? 'memory' : 'guided';
    const label = { memory: 'Play from memory', guided: 'Show me with arrows' };
    return `<div class="actions">
        ${finished() && stage === 'memory' ? '<button class="main" data-act="continue">Play on from here</button>' : ''}
        <button class="${finished() && stage === 'guided' ? 'main' : 'plain'}" data-act="stage" data-value="${other}">${label[other]}</button>
        ${step ? `<button class="plain" data-act="stage" data-value="${stage}">Start over</button>` : ''}
      </div>
      <ul class="lines">${lessons.map((l) => `<li><button style="--c:${l.color}" data-act="lesson" data-value="${l.id}" aria-pressed="${l === lesson}">
        <b>${l.name}</b>${done.includes(l.id) ? ' (complete)' : ''}<span>${l.summary}</span></button></li>`).join('')}</ul>`;
  }

  const track = () => lesson.steps.map((s, i) => {
    const state = i < step ? 'done' : i === step ? 'here' : '';
    const hidden = stage === 'memory' && i >= step;
    return `<li class="${state}"${state === 'here' ? ' aria-current="step"' : ''}>${hidden ? '?' : s.white}</li>`;
  }).join('');

  start(lessons[0], 'guided');
  addMode('learn', {
    color: () => lesson.color,
    controls,
    track,
    move,
    board() {
      const canMove = !busy && !finished();
      const arrow = canMove && (stage === 'guided' || misses > 1);
      return { game, side: 'w', canMove, marks: arrow ? [{ ...expected(), brush: 'blue' }] : [] };
    },
    actions: {
      lesson: (id) => { start(lessons.find((l) => l.id === id), 'guided'); render(); },
      stage: (next) => { start(lesson, next); render(); },
      continue: () => playOn(game.history()),
    },
  });
}
