import { z } from 'zod';
import { ZoneId } from './comum.ts';

// Histórico de dias úteis (D-93): base da Análise e do bloco "minutos em risco por dia útil" do caso.

/** Dias úteis mostrados na tela do caso. */
export const DIAS_HISTORICO_ZONA = 14;
export type DiaMedido = {
  dia: string;
  /** Segundos em risco. Nulo = sem dado. */
  valor: number | null;
  /** Falso com menos de 70% do tempo normal observado: aparece listrado e fica fora das médias. */
  completo: boolean;
};
/** Ação corretiva concluída. A tela marca a data e diz "depois de", nunca que a ação causou a mudança. */
export type AcaoEncerrada = {
  id: string; incidentId: string; descricao: string; zona: { id: string; name: string } | null;
  criadaEm: string; em: string;
  /** Dia local em que fechou. */
  dia: string;
};
export const FiltroHistoricoZona = z.object({ zona: ZoneId });
/** `acoes` é nulo para quem não trata ocorrências. */
export type HistoricoZona = { zona: { id: string; name: string }; dias: DiaMedido[]; acoes: AcaoEncerrada[] | null };
