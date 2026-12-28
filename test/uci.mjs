// Runs the bundled engine in Node, one process per caller.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
const bin = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url));

export function startUci() {
  const p = spawn(process.execPath, [bin], { stdio: ['pipe', 'pipe', 'inherit'] });
  const port = { postMessage: (s) => p.stdin.write(s + '\n'), onmessage: null, terminate: () => p.kill() };
  createInterface({ input: p.stdout }).on('line', (data) => port.onmessage?.({ data }));
  return port;
}
