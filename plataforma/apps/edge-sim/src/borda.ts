import { createHash } from 'node:crypto';
import { avaliarPresenca, ConfigBorda, pontoEmPoligono, type AmostraRastro, type ConfigBorda as TConfig, type ZonaVigente } from '@sst/contracts';
import { Mundo } from './mundo/mundo.ts';
import type { Ritmo } from './mundo/ritmo.ts';
import type { Outbox } from './outbox/outbox.ts';
import { Amostragem } from './regras/amostragem.ts';
import { MaquinaZonas, type Observacao } from './regras/maquina.ts';
import { Enviador } from './sync/enviador.ts';
import type { RedeSimulada } from './sync/rede.ts';

export type OpcoesBorda = { api: string; deviceId: string; token: string; modelVersion: string; outbox: Outbox; rede: RedeSimulada; semente?: number; trabalhadores?: number; ritmo?: Ritmo; novoId?: () => string };

/**
 * A placa simulada. Decide localmente com a configuração que tiver em cache: sem rede, continua
 * detectando, sinalizando e gravando na Outbox (regra arquitetural da seção 3.6).
 */
export class BordaSimulada {
  readonly maquina: MaquinaZonas;
  readonly amostragem = new Amostragem();
  readonly enviador: Enviador;
  readonly mundo: Mundo;
  config: TConfig | null;
  ultimas: Observacao[] = [];
  private readonly inicio = Date.now();

  constructor(private readonly o: OpcoesBorda) {
    this.maquina = new MaquinaZonas(1500, o.novoId);
    this.enviador = new Enviador({ outbox: o.outbox, api: o.api, deviceId: o.deviceId, token: o.token, transporte: o.rede.transporte });
    const salva = o.outbox.ler('config');
    this.config = salva ? ConfigBorda.parse(JSON.parse(salva)) : null;
    this.mundo = new Mundo(this.config?.floor ?? { widthM: 6, lengthM: 8 }, o.trabalhadores ?? 4, o.semente, o.ritmo);
  }

  private async chamar(caminho: string, init: RequestInit = {}) {
    return this.o.rede.transporte(`${this.o.api}/api/v1/edge${caminho}`, {
      ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.o.token}` },
    });
  }

  /** Baixa a configuração. Falha de rede mantém a última válida. Devolve true se mudou. */
  async atualizarConfig(): Promise<boolean> {
    try {
      const r = await this.chamar('/config');
      if (!r.ok) return false;
      const nova = ConfigBorda.parse(await r.json());
      if (nova.configVersion === this.config?.configVersion) return false;
      this.config = nova;
      this.o.outbox.gravar('config', JSON.stringify(nova));
      this.mundo.definirPiso(nova.floor);
      return true;
    } catch {
      return false;
    }
  }

  zonasEm(p: { x: number; z: number }): ZonaVigente[] {
    return (this.config?.zones ?? []).filter((z) => pontoEmPoligono(p, z.polygonXZ));
  }

  /** Um quadro: mundo → regras → Outbox. Não toca a rede. */
  quadro(agora: number, dtMs: number) {
    const cfg = this.config;
    this.ultimas = this.mundo.passo(agora, dtMs);
    if (!cfg) return [];
    const zonasDe = new Map(this.ultimas.map((ob) => [ob.posicao, this.zonasEm(ob.posicao)]));
    const eventos = this.maquina.passo(this.ultimas, cfg.zones, (p, z) => zonasDe.get(p)!.includes(z), {
      homographyVersion: cfg.homographyVersion ?? 1, modelVersion: this.o.modelVersion,
    }, agora);
    for (const e of eventos) {
      // A evidência fica na borda; só o hash viaja (D-05). Aqui ela é um descritor sintético, não uma imagem.
      const evidencia = e.eventType === 'EVENT_RESOLVED' ? null : `evidencias/${e.eventId}.jpg`;
      const comHash = evidencia ? { ...e, evidenceSha256: createHash('sha256').update(`simulado:${e.eventId}`).digest('hex') } : e;
      this.o.outbox.registrar(this.o.deviceId, comHash, evidencia);
    }
    // Também com o piso vazio: o minuto sem ninguém é enviado como zero.
    const pessoas = this.ultimas.map((ob) => ({ trackRef: ob.trackRef, ppe: ob.ppe, zonas: zonasDe.get(ob.posicao)! }));
    for (const fechada of this.amostragem.quadro(agora, pessoas, cfg.zones)) this.o.outbox.registrarObservacao(fechada);
    return eventos;
  }

  /** Posições do último quadro. A zona e a marca de risco são as mesmas da contagem do tempo em risco (D-72). */
  rastros(): AmostraRastro[] {
    return this.ultimas.map((ob) => {
      const zonas = this.zonasEm(ob.posicao);
      const presenca = avaliarPresenca(ob.ppe, zonas);
      return {
        trackRef: ob.trackRef, capturedAt: new Date(ob.instante).toISOString(),
        position: { x: Math.round(ob.posicao.x * 100) / 100, z: Math.round(ob.posicao.z * 100) / 100 },
        ppe: ob.ppe, zoneId: (presenca?.zona ?? zonas[0])?.zoneId ?? null, risk: presenca?.parcela != null,
      };
    });
  }

  async enviarRastros() {
    if (this.ultimas.length === 0) return;
    const samples = this.rastros();
    // Posição é efêmera: sem rede, simplesmente não é enviada (não entra na Outbox).
    await this.chamar('/tracks', { method: 'POST', body: JSON.stringify({ deviceId: this.o.deviceId, samples }) }).catch(() => undefined);
  }

  async enviarSaude(fps: number) {
    const agora = new Date().toISOString();
    const t = (Date.now() - this.inicio) / 1000;
    // Valores sintéticos do dispositivo simulado; a placa real enviará os medidos.
    await this.chamar('/heartbeat', { method: 'POST', body: JSON.stringify({ deviceId: this.o.deviceId, sentAt: agora, firmwareVersion: 'edge-sim-0.1', modelVersion: this.o.modelVersion }) }).catch(() => undefined);
    await this.chamar('/telemetry', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: this.o.deviceId, capturedAt: agora, cpuPct: Math.round((45 + 10 * Math.sin(t / 30)) * 10) / 10,
        tempC: Math.round((55 + 4 * Math.sin(t / 90)) * 10) / 10, ramUsedGiB: 1.3, diskFreeGiB: 11.6, fps: Math.round(fps * 10) / 10,
        outboxPending: this.o.outbox.contagem().PENDING,
      }),
    }).catch(() => undefined);
  }
}
