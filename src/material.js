// Which pieces each side has taken, worked out from the position alone, so it also works when looking back.
const PIECES = { p: ['pawn', 1, 8], n: ['knight', 3, 2], b: ['bishop', 3, 2], r: ['rook', 5, 2], q: ['queen', 9, 1] }; // name, value, number at the start

// Returns { w: { taken, ahead }, b: { taken, ahead } }. taken lists what that side took, cheapest first.
export function material(fen) {
  const board = fen.split(' ')[0];
  const side = (toCase) => {
    const missing = {};
    let worth = 0, promoted = 0;
    for (const [type, [, value, atStart]] of Object.entries(PIECES)) {
      const left = board.split(toCase(type)).length - 1;
      worth += left * value;
      missing[type] = Math.max(0, atStart - left);
      promoted += Math.max(0, left - atStart);
    }
    missing.p -= promoted; // These pawns became other pieces. Nobody took them.
    return { worth, lost: Object.keys(PIECES).flatMap((type) => Array(Math.max(0, missing[type])).fill(type)) };
  };
  const white = side((type) => type.toUpperCase()), black = side((type) => type);
  const lead = white.worth - black.worth;
  return { w: { taken: black.lost, ahead: Math.max(0, lead) }, b: { taken: white.lost, ahead: Math.max(0, -lead) } };
}

// The row of pieces next to a player. color is the color of the pieces taken.
export function tray({ taken, ahead }, color) {
  const kinds = [...new Set(taken)].map((type) => ({ name: PIECES[type][0], count: taken.filter((t) => t === type).length }));
  return {
    html: kinds.map(({ name, count }) => `<span>${`<piece class="${color} ${name}"></piece>`.repeat(count)}</span>`).join('') + (ahead ? `<b>+${ahead}</b>` : ''),
    label: `${kinds.map(({ name, count }) => `${count} ${name}${count > 1 ? 's' : ''}`).join(', ') || 'nothing'}${ahead ? `, ${ahead} ahead` : ''}`,
  };
}
