// Talks UCI to a Stockfish worker. Searches run one at a time, in order.
export function createEngine(port) {
  let onLine = () => {};
  port.onmessage = (e) => String(e.data).split('\n').forEach((l) => onLine(l.trim()));
  const ask = (commands, until, each = () => {}) =>
    new Promise((resolve) => {
      onLine = (l) => (l.startsWith(until) ? resolve(l) : each(l));
      commands.forEach((c) => port.postMessage(c));
    });
  let queue = ask(['uci'], 'uciok').then(() => ask(['isready'], 'readyok'));

  return {
    ready: queue,
    // Returns lines best first: { cp } or { mate }, from the side to move, plus pv in UCI.
    analyse(fen, { depth = 12, lines = 1 } = {}) {
      const run = async () => {
        const found = [];
        await ask(
          [`setoption name MultiPV value ${lines}`, `position fen ${fen}`, `go depth ${depth}`],
          'bestmove',
          (l) => {
            const m = l.match(/ multipv (\d+) score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).* pv (.+)$/);
            if (m) found[m[1] - 1] = { [m[2]]: Number(m[3]), pv: m[4].split(' ') };
          },
        );
        return found.filter(Boolean);
      };
      const result = queue.then(run);
      queue = result.catch(() => {});
      return result;
    },
    stop: () => port.terminate(),
  };
}
