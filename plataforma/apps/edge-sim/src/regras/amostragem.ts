import { avaliarEpi, avaliarPresenca, presencaPior, zonaMonitorada, type ContagemPresenca, type EstadosEpi, type Observacao, type Presenca, type ZonaVigente } from '@sst/contracts';

export type PessoaNoQuadro = { trackRef: string; ppe: EstadosEpi; zonas: readonly ZonaVigente[] };
type Conta = { zona: ZonaVigente; total: number; conformes: number; incertas: number; presenca: ContagemPresenca };

const contaVazia = (zona: ZonaVigente): Conta => ({
  zona, total: 0, conformes: 0, incertas: 0,
  presenca: { samples: 0, unverifiedSamples: 0, riskSamples: 0, withoutHelmet: 0, withoutVest: 0, withoutBoth: 0, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0 },
});
const chaveZona = (z: ZonaVigente) => `${z.zoneId}|${z.version}`;

/**
 * Agregado por minuto e zona monitorada (que exige EPI ou é de risco), com duas contagens:
 * - por zona (D-06): uma amostra por rastro, zona e segundo. É o denominador da taxa de conformidade;
 * - por pessoa (D-72): cada rastro conta uma vez por segundo, na zona de pior estado. É o tempo em risco.
 *
 * Todo minuto com quadro gera uma linha por zona, mesmo com zero pessoas. Minuto sem quadro (placa parada) não gera
 * nada: é assim que o servidor separa "zero" de "sem dado". A regra é a da versão da zona vigente em cada quadro.
 */
export class Amostragem {
  private janela: number | null = null;
  private segundo: number | null = null;
  private vistos = new Set<string>();
  private pessoas = new Map<string, Presenca<ZonaVigente>>();
  private contas = new Map<string, Conta>();

  constructor(private readonly janelaS = 60) {}

  /** Chamado a cada quadro, com ou sem gente. Devolve as janelas que fecharam. */
  quadro(instante: number, pessoas: readonly PessoaNoQuadro[], vigentes: readonly ZonaVigente[]): Observacao[] {
    const segundo = Math.floor(instante / 1000);
    if (segundo !== this.segundo) {
      this.fecharSegundo();
      this.segundo = segundo;
    }
    const fechadas = this.fecharSeMudou(instante);
    for (const z of vigentes) if (zonaMonitorada(z) && !this.contas.has(chaveZona(z))) this.contas.set(chaveZona(z), contaVazia(z));

    for (const p of pessoas) {
      for (const zona of p.zonas) {
        const conta = this.contas.get(chaveZona(zona));
        const chave = `${p.trackRef}|${zona.zoneId}`;
        if (!conta || this.vistos.has(chave)) continue;
        this.vistos.add(chave);
        const epi = avaliarEpi(p.ppe, zona.requiredEpi);
        conta.total++;
        if (epi === 'OK') conta.conformes++;
        if (epi === 'INCERTO') conta.incertas++;
      }
      const agora = avaliarPresenca(p.ppe, p.zonas);
      const antes = this.pessoas.get(p.trackRef);
      if (agora && (!antes || presencaPior(agora, antes) > 0)) this.pessoas.set(p.trackRef, agora);
    }
    return fechadas;
  }

  /** Fim do segundo: cada pessoa entra uma vez só, com o pior estado que teve nele. */
  private fecharSegundo() {
    for (const { zona, parcela, semVerificacao } of this.pessoas.values()) {
      const c = this.contas.get(chaveZona(zona))!.presenca;
      c.samples++;
      if (semVerificacao) c.unverifiedSamples++;
      if (parcela) {
        c.riskSamples++;
        c[parcela]++;
      }
    }
    this.pessoas.clear();
    this.vistos.clear();
  }

  private fecharSeMudou(instante: number): Observacao[] {
    const janela = Math.floor(instante / (this.janelaS * 1000)) * this.janelaS * 1000;
    const inicio = this.janela;
    this.janela = janela;
    if (inicio === null || inicio === janela) return [];
    const saida = [...this.contas.values()].map((c) => ({
      zoneId: c.zona.zoneId, zoneVersion: c.zona.version, periodStart: new Date(inicio).toISOString(), periodSeconds: this.janelaS,
      totalSamples: c.total, compliantSamples: c.conformes, unknownSamples: c.incertas, presence: c.presenca,
    }));
    this.contas.clear();
    return saida;
  }
}
