import { createEngine } from './engine.js';
import { $ } from './ui.js';

export function startEngine(onFail) {
  // Chrome will not let a worker fetch anything when the page is a local file,
  // so the engine's own request for its data is answered from inside the worker.
  const js = $('engine-js').textContent.replaceAll('<\\/script', '</script');
  const prelude = `const wasm = Uint8Array.from(atob('${$('engine-wasm').textContent}'), (c) => c.charCodeAt(0));
    self.fetch = async () => new Response(wasm, { headers: { 'Content-Type': 'application/wasm' } });\n`;
  const url = URL.createObjectURL(new Blob([prelude, js], { type: 'text/javascript' }));
  const engine = createEngine(new Worker(`${url}#engine.wasm`));
  const timer = setTimeout(onFail, 15000);
  engine.ready.then(() => clearTimeout(timer));
  return engine;
}
