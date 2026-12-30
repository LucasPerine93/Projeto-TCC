import { navegarPara } from "../app.js";
import { agrupar } from "../utils/ocorrencias.js";

// As telas de câmera, ocorrências e painel usam a mesma lista, para não buscar três vezes.
let grupos = [];
let buscando = null;

/** Lê os registros do pendrive e devolve as ocorrências, da mais nova para a mais antiga. */
export function buscarOcorrencias() {
  buscando ??= (async () => {
    try {
      const resposta = await fetch("/listar_ocorrencias");
      if (resposta.status === 401) {
        navegarPara("telaBloqueio");
        return grupos;
      }
      if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
      grupos = agrupar(await resposta.json());
      return grupos;
    } finally {
      buscando = null;
    }
  })();
  return buscando;
}
