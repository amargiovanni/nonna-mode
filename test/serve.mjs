// Server minimo per la pagina demo: npm run demo
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

export function servi(porta = 8080) {
  const server = createServer(async (_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(await readFile(new URL('../demo/index.html', import.meta.url)));
  });
  return new Promise((ok) => server.listen(porta, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  await servi();
  console.log('Demo su http://localhost:8080');
}
