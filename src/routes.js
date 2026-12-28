// The opening map: only the lines from lessons.js, one stop for each of White's moves.
// Lines that share moves share stops, then branch where Black's answer differs.
import { lessons } from './lessons.js';

const ROW = 76, LINE = 44; // Row height, and where the track sits inside a row.
const x = (i) => 3.5 + i * 10.2; // Percent of the map's width.

const plies = (l) => l.steps.flatMap((s) => [s.white, s.black].filter(Boolean));
function common(a, b) {
  const [p, q] = [plies(a), plies(b)];
  let n = 0;
  while (n < p.length && p[n] === q[n]) n++;
  return Math.ceil(n / 2); // White moves in common.
}

// Lines that leave late sit nearest their parent, so no two tracks cross.
const rows = lessons.map((lesson, i) => {
  const earlier = lessons.slice(0, i).map((parent) => ({ parent, shared: common(parent, lesson) }));
  return { lesson, ...(earlier.sort((a, b) => b.shared - a.shared)[0] ?? { parent: null, shared: 0 }) };
}).sort((a, b) => !!a.parent - !!b.parent || b.shared - a.shared);
const y = (lesson) => rows.findIndex((r) => r.lesson === lesson) * ROW + LINE;
const forks = Math.max(...rows.map((r) => r.shared));

function owner(lesson, i) {
  const row = rows.find((r) => r.lesson === lesson);
  return i < row.shared ? owner(row.parent, i) : lesson;
}

// at: { lesson, move, memory, viewing } while a line is being played. viewing is the stop shown on the board.
export function routes({ done, next, at }) {
  const tracks = [], stops = [], names = [];
  const reached = (lesson, i) => at && i < at.move && owner(at.lesson, i) === lesson;
  const target = (lesson, i) => at && i === at.move && owner(at.lesson, i) === lesson;
  for (const { lesson, parent, shared } of rows) {
    const top = y(lesson), last = x(lesson.steps.length - 1);
    const learned = done.includes(lesson.id);
    if (parent) tracks.push(`<path stroke="${lesson.color}" d="M${x(shared - 1)} ${y(parent)} V${top - 14} l2.5 14 H${last}"/>`);
    else tracks.push(`<path stroke="${lesson.color}" d="M${x(0)} ${top} H${last}"/><path stroke="#132e56" d="M${x(0)} ${top} H${x(forks - 1)}"/>`);
    lesson.steps.slice(shared).forEach((step, k) => {
      const i = k + shared;
      const passed = reached(lesson, i), now = target(lesson, i);
      const color = !parent && i < forks ? '#132e56' : lesson.color;
      const cls = `stop${passed || learned ? ' filled' : ''}${now ? ' now' : ''}${passed && at.viewing === i ? ' viewing' : ''}`;
      const place = `left:${x(i)}%;top:${top}px;color:${color}`;
      stops.push(passed
        ? `<button class="${cls}" style="${place}" data-act="seek" data-value="${2 * i + 1}" aria-label="Look back at ${step.white}"></button>`
        : `<i class="${cls}" style="${place}" aria-hidden="true"></i>`);
      if (!at?.memory || passed) stops.push(`<span class="san${!parent && i < forks ? ' beside' : ''}" style="left:${x(i)}%;top:${top + 11}px" aria-hidden="true">${step.white}</span>`);
    });
    const current = at?.lesson === lesson;
    names.push(`<button class="route" data-act="pick" data-value="lesson:${lesson.id}" ${current ? 'aria-current="true"' : ''} style="left:${parent ? x(shared) - 5 : 0}%;top:${top - LINE + 3}px;height:${ROW - 6}px">
      <b>${lesson.name}</b><small>${learned ? '✓ Learned' : `${lesson.steps.length} moves`}</small>${next === lesson.id && !current ? '<em>Suggested</em>' : ''}</button>`);
  }
  const height = rows.length * ROW;
  return `<div class="routes" style="height:${height}px"><svg viewBox="0 0 100 ${height}" preserveAspectRatio="none" aria-hidden="true">${tracks.reverse().join('')}</svg>${names.join('')}${stops.join('')}</div>`;
}
