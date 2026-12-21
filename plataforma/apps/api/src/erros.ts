/** Erro com status HTTP e código estável, que vira JSON { error, detail? }. */
export class ErroHttp extends Error {
  constructor(readonly status: number, readonly codigo: string, readonly detalhe?: unknown) {
    super(codigo);
  }
}
