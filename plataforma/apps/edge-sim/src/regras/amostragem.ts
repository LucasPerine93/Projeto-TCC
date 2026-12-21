import type { EstadosEpi, Observacao, ZonaVigente } from '@sst/contracts';
import { avaliar } from './maquina.ts';

/**
 * Denominador da taxa de conformidade (D-06): uma amostra por rastro, por zona com EPI exigido,
 * por segundo. Conforme = todos os exigidos PRESENT; indeterminada = condição INCERTO.
 */
export class Amostragem {
  private janela: number | null = null;
  private ultimoSegundo = new Map<string, number>();
  private contas = new Map<string, { zona: ZonaVigente; total: number; conformes: number; incertas: number }>();

  constructor(private readonly janelaS = 60) {}

  registrar(instante: number, trackRef: string, ppe: EstadosEpi, zonasDoRastro: readonly ZonaVigente[]): Observacao[] {
    const fechadas = this.fecharSeMudou(instante);
    const segundo = Math.floor(instante / 1000);
    for (const zona of zonasDoRastro) {
      if (zona.requiredEpi.length === 0) continue;
      const chave = `${trackRef}|${zona.zoneId}`;
      if (this.ultimoSegundo.get(chave) === segundo) continue;
      this.ultimoSegundo.set(chave, segundo);
      const conta = this.contas.get(`${zona.zoneId}|${zona.version}`) ?? { zona, total: 0, conformes: 0, incertas: 0 };
      const c = avaliar(ppe, zona);
      conta.total++;
      if (c === 'OK') conta.conformes++;
      if (c === 'INCERTO') conta.incertas++;
      this.contas.set(`${zona.zoneId}|${zona.version}`, conta);
    }
    return fechadas;
  }

  private fecharSeMudou(instante: number): Observacao[] {
    const janela = Math.floor(instante / (this.janelaS * 1000)) * this.janelaS * 1000;
    if (this.janela === null) this.janela = janela;
    if (janela === this.janela) return [];
    const inicio = this.janela;
    this.janela = janela;
    const saida = [...this.contas.values()].map((c) => ({
      zoneId: c.zona.zoneId, zoneVersion: c.zona.version, periodStart: new Date(inicio).toISOString(), periodSeconds: this.janelaS,
      totalSamples: c.total, compliantSamples: c.conformes, unknownSamples: c.incertas,
    }));
    this.contas.clear();
    this.ultimoSegundo.clear();
    return saida;
  }
}
