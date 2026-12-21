import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Torre de sinalização simulada (B.3, item 4). Serve uma página que assina o canal local da placa
 * simulada (edge-sim, /sinal) e imita a torre e os LEDs de zona, antes de o sinalizador físico existir.
 * Só escuta nesta máquina.
 */
try {
  process.loadEnvFile(path.resolve(import.meta.dirname, '../../../.env'));
} catch {
  /* sem .env: usa o ambiente do processo */
}
const porta = Number(process.env.SIGNAL_PORT ?? 4200);
const controle = process.env.SIM_CONTROL_URL ?? `http://127.0.0.1:${process.env.SIM_CONTROL_PORT ?? 4100}`;
const exigir = createRequire(import.meta.url);
const arquivos: Record<string, [string, string]> = {
  '/': [path.join(import.meta.dirname, '../publico/index.html'), 'text/html; charset=utf-8'],
  '/fontes/hanken.woff2': [exigir.resolve('@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2'), 'font/woff2'],
  '/fontes/plex-mono.woff2': [exigir.resolve('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2'), 'font/woff2'],
};

createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/config.json') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ canal: `${controle}/sinal` }));
  }
  const alvo = req.method === 'GET' ? arquivos[req.url ?? ''] : undefined;
  if (!alvo) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Não encontrado');
  }
  res.writeHead(200, {
    'Content-Type': alvo[1],
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': `default-src 'self'; connect-src 'self' ${new URL(controle).origin}; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self'`,
  });
  res.end(readFileSync(alvo[0]));
}).listen(porta, '127.0.0.1', () => console.log(`[signal-sim] torre em http://127.0.0.1:${porta} · canal ${controle}/sinal`));
