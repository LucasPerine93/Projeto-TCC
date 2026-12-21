import { EventEmitter } from 'node:events';
import type { MensagemTempoReal } from '@sst/contracts';

/**
 * Barramento em memória entre a ingestão e o canal SSE do portal. Um processo, um servidor local
 * (DECISOES D-01): não precisa de broker. Só publica depois do commit, então tudo o que chega ao
 * portal já está gravado.
 */
export class Barramento {
  private readonly emissor = new EventEmitter().setMaxListeners(200);
  publicar(m: MensagemTempoReal) {
    this.emissor.emit('m', m);
  }
  assinar(fn: (m: MensagemTempoReal) => void) {
    this.emissor.on('m', fn);
    return () => void this.emissor.off('m', fn);
  }
}
