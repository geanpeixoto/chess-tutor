// Packs the app, pieces and engine into one file that opens without a server.
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const engine = 'node_modules/stockfish/bin/stockfish-19-lite-single';
const [app, engineJs, wasm, notices] = await Promise.all([
  build({ entryPoints: ['src/main.js'], bundle: true, minify: true, write: false, outdir: 'out', format: 'iife' }),
  readFile(`${engine}.js`, 'utf8'),
  readFile(`${engine}.wasm`, 'base64'),
  readFile('THIRD_PARTY_NOTICES.md', 'utf8'),
]);
const text = (ext) => app.outputFiles.find((f) => f.path.endsWith(ext)).text;
const safe = (js) => js.replaceAll('</script', '<\\/script');
const html = (await readFile('src/index.html', 'utf8'))
  .replace('/*css*/', () => text('.css'))
  .replace('/*notices*/', () => safe(notices))
  .replace('/*engine-js*/', () => safe(engineJs))
  .replace('/*engine-wasm*/', () => wasm)
  .replace('/*app*/', () => safe(text('.js')));
await writeFile('chess-tutor.html', html);
console.log(`chess-tutor.html ${(html.length / 1e6).toFixed(1)} MB`);
