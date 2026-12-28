import { Chess } from 'chess.js';

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const pieceName = (type) => NAMES[type];

// One number per engine line. Mates sit far outside any centipawn score.
export const score = (line) =>
  line.mate === undefined ? line.cp : line.mate > 0 ? 100000 - line.mate : -100000 - line.mate;

// Chance of winning, 0 to 1. A lost pawn matters more in an even game than in a won one.
export const winChance = (cp) => 1 / (1 + Math.exp(-0.00368208 * cp));

export const toMove = (uci) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

// `before` and `after` are the engine's best lines in the positions around the move.
// Pass `after` as null when the move ended the game.
export function review(fen, move, before, after) {
  const game = new Chess(fen);
  const best = game.move(toMove(before.pv[0]));
  game.undo();
  const played = game.move(move);
  if (played.san === best.san || game.isCheckmate())
    return { verdict: 'best', text: `${played.san} is the move I would play too.` };

  const afterScore = after ? -score(after) : 0;
  const loss = winChance(score(before)) - winChance(afterScore);
  const verdict = loss >= 0.15 ? 'mistake' : loss >= 0.07 ? 'shaky' : 'good';
  if (verdict === 'good') return { verdict, text: `${played.san} is a sound move.` };

  const reply = after && threat(game, after);
  const better = before.mate > 0
    ? `${best.san} ${before.mate === 1 ? 'was checkmate' : `forced checkmate in ${before.mate}`}.`
    : best.captured
      ? `You could have taken the ${pieceName(best.captured)} with ${best.san}.`
      : `${best.san} was stronger.`;
  return { verdict, text: reply ? reply.text : `${played.san} ends the game in a draw.`, threat: reply?.arrow, better, best };
}

// The arrow is only for replies that take something or mate. A quiet reply is no threat to point at.
function threat(game, line) {
  const them = game.turn() === 'w' ? 'White' : 'Black';
  const reply = game.move(toMove(line.pv[0]));
  game.undo();
  const arrow = line.mate > 0 || reply.captured ? { from: reply.from, to: reply.to } : undefined;
  if (line.mate > 0)
    return { arrow, text: line.mate === 1 ? `${them} has ${reply.san}, checkmate.` : `${them} can now force checkmate, starting with ${reply.san}.` };
  if (reply.captured) return { arrow, text: `${them} can play ${reply.san} and take your ${pieceName(reply.captured)}.` };
  return { text: `${them}’s strongest reply is ${reply.san}.` };
}

// Picks among all moves. A wider spread makes worse moves more likely.
export function pickReply(lines, spread, random = Math.random) {
  if (!spread) return lines[0].pv[0];
  const top = score(lines[0]);
  const weights = lines.map((l) => Math.exp((score(l) - top) / spread));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  return (lines.find((_, i) => (r -= weights[i]) < 0) ?? lines[0]).pv[0];
}
