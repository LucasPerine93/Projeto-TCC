import type { Request, Response } from 'express';
import type { Barramento } from './barramento.ts';

/**
 * Canal SSE do portal (DECISOES D-02): fluxo só servidor → navegador, usa o cookie da sessão e o
 * navegador reconecta sozinho. Escritas continuam por REST.
 */
export function canalSse(barramento: Barramento, intervaloMs = 15_000) {
  return (req: Request, res: Response) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    const sair = barramento.assinar((m) => res.write(`event: ${m.tipo}\ndata: ${JSON.stringify(m.dados)}\n\n`));
    // Comentário periódico: mantém a conexão aberta através de proxies.
    const pulso = setInterval(() => res.write(': pulso\n\n'), intervaloMs);
    req.on('close', () => {
      clearInterval(pulso);
      sair();
    });
  };
}
