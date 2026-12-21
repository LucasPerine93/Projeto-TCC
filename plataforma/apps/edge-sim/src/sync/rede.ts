export type Transporte = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Rede com falhas controláveis, para os ensaios F3 e F4 e para a demonstração.
 * - offline: a requisição nem sai da placa;
 * - respostasPerdidas: a requisição chega ao servidor e é processada, mas a resposta se perde.
 */
export class RedeSimulada {
  online = true;
  respostasPerdidas = 0;
  requisicoes = 0;

  constructor(private readonly base: Transporte = (u, i) => fetch(u, i)) {}

  readonly transporte: Transporte = async (url, init) => {
    if (!this.online) throw new Error('NETWORK_DOWN');
    this.requisicoes++;
    const resposta = await this.base(url, { ...init, signal: AbortSignal.timeout(10_000) });
    if (this.respostasPerdidas > 0) {
      this.respostasPerdidas--;
      await resposta.arrayBuffer();
      throw new Error('RESPONSE_LOST');
    }
    return resposta;
  };
}
