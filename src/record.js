// The coach's written record of a game or a set of exercises. Plain data, so it can be saved with the game.
// An entry is a chapter { heading } or a position { fen, last, marks, move, no, color, san, undone, title, mark, text, brief }.
export const newBook = () => ({ entries: [], line: [] }); // line: indexes of the entries for the moves now on the board.

export function startChapter(book, heading) {
  book.line = [];
  book.entries.push({ heading });
}

export function collect(book, { game, marks = [] }, note) {
  const { entries, line } = book;
  const moves = game.history({ verbose: true });
  while (line.length && entries[line.at(-1)].fen !== moves[line.length - 1]?.after) {
    const gone = line.pop();
    for (const e of entries) if (e.move === gone) e.undone = true;
  }
  for (const m of moves.slice(line.length)) {
    line.push(entries.length);
    entries.push({ move: entries.length, no: Number(m.before.split(' ')[5]), color: m.color, san: m.san, fen: m.after, last: [m.from, m.to], marks: [] });
  }
  if (!note) return;
  let entry = entries.at(-1);
  const here = entry && !entry.undone && entry.fen === game.fen();
  if (!here || (entry.title && entry.title !== note.title)) {
    const { last } = entries[line.at(-1)] ?? {};
    entry = { move: line.at(-1), fen: game.fen(), last };
    entries.push(entry);
  }
  Object.assign(entry, note, { marks });
}

const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const label = (e) => `${e.no}${e.color === 'w' ? '.' : '…'} ${e.san}`;
export const nameOf = (e) => e.san ? label(e) : e.title && e.title !== 'Starting position' ? e.title : 'the start';

// Moves run together like a printed game. Comments worth reading get a paragraph of their own.
export function pages(book, selected) {
  let html = '', run = '', previous = null;
  const flush = () => { if (run) html += `<p class="run">${run}</p>`; run = ''; };
  book.entries.forEach((e, i) => {
    const live = i === book.entries.length - 1;
    const current = selected === i || (selected === null && live) ? ' aria-current="true"' : '';
    const act = `data-act="seek" data-value="${i}"${current}`;
    if (e.heading) { flush(); html += `<h3>${e.heading}</h3>`; previous = null; return; }
    const written = e.title && !e.brief && !(live && selected === null); // The newest comment is in the coach's card.
    if (!written) {
      if (e.san) {
        const follows = previous?.color === 'w' && e.color === 'b' && previous.no === e.no && run;
        run += `<button ${act} class="${e.undone ? 'undone' : ''}">${follows ? e.san : label(e)}${e.brief ? e.mark : ''}</button> `;
      }
    } else {
      flush();
      const named = e.san && !e.title.startsWith(e.san);
      html += `<button ${act} class="note${e.mark?.startsWith('?') ? ' bad' : ''}">${named ? `<b>${label(e)}</b> ` : ''}<strong>${escape(e.title)}${e.mark ? ` ${e.mark}` : ''}</strong>${e.undone && e.san ? ' <small>Taken back</small>' : ''}<span>${escape(e.text.join(' '))}</span></button>`;
    }
    previous = e.san && !written ? e : null;
  });
  flush();
  return html;
}
