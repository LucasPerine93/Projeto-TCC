import type { EpiAssessment, EstadosEpi, PosicaoMetros } from '@sst/contracts';
import { criarAleatorio, type Aleatorio } from '../aleatorio.ts';
import type { Observacao } from '../regras/maquina.ts';
import { RITMO_CONTINUO, type Posto, type Ritmo } from './ritmo.ts';

type Trabalhador = {
  trackRef: string;
  posicao: PosicaoMetros;
  destino: PosicaoMetros;
  velocidade: number;
  ppe: EstadosEpi;
  pausaAte: number;
  pausaMs: readonly [number, number];
  saiEm: number;
};

/** Pessoa do roteiro de demonstração: anda até o destino pedido e fica lá, com os EPIs que o roteiro mandar. */
export type PedidoRoteiro = { destino: PosicaoMetros; ppe: EstadosEpi; velocidade?: number; teleporte?: boolean };

/**
 * Piso com trabalhadores abstratos. Nenhuma identidade: cada rastro recebe um identificador
 * temporário que é trocado quando a pessoa "sai" da cena. Tudo aqui é sintético.
 */
export class Mundo {
  private readonly rnd: Aleatorio;
  private trabalhadores: Trabalhador[] = [];
  private sessao: string;
  private contador = 0;
  private roteiro: Trabalhador | null = null;

  constructor(private piso: { widthM: number; lengthM: number }, private readonly quantidade = 4, semente = 2026, private readonly ritmo: Ritmo = RITMO_CONTINUO) {
    this.rnd = criarAleatorio(semente);
    this.sessao = Math.floor(this.rnd() * 36 ** 4).toString(36).padStart(4, '0');
  }

  definirPiso(piso: { widthM: number; lengthM: number }) {
    this.piso = piso;
  }

  private ponto(): PosicaoMetros {
    return { x: this.rnd.entre(0.3, this.piso.widthM - 0.3), z: this.rnd.entre(0.3, this.piso.lengthM - 0.3) };
  }

  /** Próximo destino e quanto tempo a pessoa fica parada lá. */
  private destino(agora: number): { destino: PosicaoMetros; pausaMs: readonly [number, number] } {
    const { postos, pausaMs } = this.ritmo;
    if (!postos) return { destino: this.ponto(), pausaMs };
    const peso = (p: Posto) => (typeof p.peso === 'number' ? p.peso : p.peso(agora));
    let sorteio = this.rnd() * postos.reduce((s, p) => s + peso(p), 0);
    const posto: Posto = postos.find((p) => (sorteio -= peso(p)) < 0) ?? postos[0]!;
    const em = (centro: number, folga: number, lado: number) => limitar((centro + this.rnd.entre(-folga, folga)) * lado, 0.3, lado - 0.3);
    return { destino: { x: em(posto.x, posto.folgaX, this.piso.widthM), z: em(posto.z, posto.folgaZ, this.piso.lengthM) }, pausaMs: posto.pausaMs };
  }

  private estadoEpi(): EpiAssessment {
    const r = this.rnd();
    const { presente, ausente } = this.ritmo.epi;
    return r < presente ? 'PRESENT' : r < presente + ausente ? 'NOT_DETECTED' : 'UNKNOWN';
  }

  private novo(agora: number): Trabalhador {
    return {
      trackRef: `t-${this.sessao}-${++this.contador}`, posicao: this.ritmo.postos ? this.destino(agora).destino : this.ponto(), ...this.destino(agora),
      velocidade: this.rnd.entre(0.6, 1.3), ppe: { helmet: this.estadoEpi(), vest: this.estadoEpi() },
      pausaAte: 0, saiEm: agora + this.rnd.entre(...this.ritmo.permanenciaMs),
    };
  }

  /** Coloca ou redireciona a pessoa do roteiro. A primeira chamada a faz entrar já no destino. */
  definirRoteiro(p: PedidoRoteiro) {
    const destino = { x: limitar(p.destino.x, 0, this.piso.widthM), z: limitar(p.destino.z, 0, this.piso.lengthM) };
    if (!this.roteiro) {
      this.roteiro = { trackRef: `demo-${this.sessao}-${++this.contador}`, posicao: destino, destino, velocidade: 1, ppe: p.ppe, pausaAte: 0, pausaMs: [0, 0], saiEm: Infinity };
    }
    this.roteiro.destino = destino;
    this.roteiro.ppe = { ...p.ppe };
    this.roteiro.velocidade = p.velocidade ?? 1;
    if (p.teleporte) this.roteiro.posicao = destino;
    return this.pessoaRoteiro;
  }

  retirarRoteiro() {
    this.roteiro = null;
  }

  get pessoaRoteiro() {
    const t = this.roteiro;
    return t && { trackRef: t.trackRef, posicao: { ...t.posicao }, destino: { ...t.destino }, ppe: { ...t.ppe }, chegou: t.posicao.x === t.destino.x && t.posicao.z === t.destino.z };
  }

  passo(agora: number, dtMs: number): Observacao[] {
    this.trabalhadores = this.trabalhadores.filter((t) => t.saiEm > agora);
    const quantos = this.ritmo.pessoas?.(agora) ?? this.quantidade;
    if (this.trabalhadores.length > quantos) this.trabalhadores.length = quantos;
    while (this.trabalhadores.length < quantos) this.trabalhadores.push(this.novo(agora));
    const roteiro = this.roteiro ? [this.passoRoteiro(this.roteiro, agora, dtMs)] : [];
    return roteiro.concat(this.trabalhadores.map((t) => {
      if (agora >= t.pausaAte) {
        const dx = t.destino.x - t.posicao.x;
        const dz = t.destino.z - t.posicao.z;
        const d = Math.hypot(dx, dz);
        const passo = (t.velocidade * dtMs) / 1000;
        if (d <= passo) {
          t.posicao = t.destino;
          const chegou = t.pausaMs;
          Object.assign(t, this.destino(agora));
          t.pausaAte = agora + this.rnd.entre(...chegou);
        } else {
          t.posicao = { x: t.posicao.x + (dx / d) * passo, z: t.posicao.z + (dz / d) * passo };
        }
      }
      // Estados mudam devagar: oclusão, pessoa tirando o capacete, etc.
      if (this.rnd() < dtMs / this.ritmo.trocaMs.helmet) t.ppe = { ...t.ppe, helmet: this.estadoEpi() };
      if (this.rnd() < dtMs / this.ritmo.trocaMs.vest) t.ppe = { ...t.ppe, vest: this.estadoEpi() };
      const conf = (s: EpiAssessment) => (s === 'PRESENT' ? Math.round(this.rnd.entre(0.6, 0.97) * 100) / 100 : null);
      return {
        trackRef: t.trackRef, instante: agora, posicao: { ...t.posicao }, ppe: { ...t.ppe },
        confianca: { person: Math.round(this.rnd.entre(0.7, 0.98) * 100) / 100, helmet: conf(t.ppe.helmet), vest: conf(t.ppe.vest) },
      };
    }));
  }

  /** A pessoa do roteiro anda em linha reta e não muda de EPI sozinha: o resultado da demonstração é repetível. */
  private passoRoteiro(t: Trabalhador, agora: number, dtMs: number): Observacao {
    const dx = t.destino.x - t.posicao.x;
    const dz = t.destino.z - t.posicao.z;
    const d = Math.hypot(dx, dz);
    const passo = (t.velocidade * dtMs) / 1000;
    t.posicao = d <= passo ? { ...t.destino } : { x: t.posicao.x + (dx / d) * passo, z: t.posicao.z + (dz / d) * passo };
    const conf = (s: EpiAssessment) => (s === 'PRESENT' ? 0.9 : null);
    return { trackRef: t.trackRef, instante: agora, posicao: { ...t.posicao }, ppe: { ...t.ppe }, confianca: { person: 0.92, helmet: conf(t.ppe.helmet), vest: conf(t.ppe.vest) } };
  }
}

const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
