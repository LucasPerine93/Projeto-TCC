import type { EstadosEpi } from './comum.ts';
import type { CodigoEpi, Severidade } from './zona.ts';

// Uma única definição de risco (D-72), usada pela placa simulada, pelo tempo em risco e pela cor da cápsula no gêmeo.

export type RegraZona = { restricted: boolean; requiredEpi: readonly CodigoEpi[] };
export type CondicaoEpi = 'OK' | 'VIOLACAO' | 'INCERTO';

/** Só o EPI: conforme, faltando ou sem verificação. É a base da taxa de conformidade. UNKNOWN nunca vira ausência. */
export function avaliarEpi(ppe: EstadosEpi, exigidos: readonly CodigoEpi[]): CondicaoEpi {
  const estados = exigidos.map((c) => (c === 'HELMET' ? ppe.helmet : ppe.vest));
  if (estados.includes('NOT_DETECTED')) return 'VIOLACAO';
  return estados.includes('UNKNOWN') ? 'INCERTO' : 'OK';
}

/** A placa só amostra zona que exige EPI ou que é de risco. Nas outras não há o que medir. */
export const zonaMonitorada = (z: RegraZona) => z.restricted || z.requiredEpi.length > 0;

export type EstadoPresenca = 'RISCO' | 'PARCIAL' | 'DESCONHECIDO' | 'CONFORME' | 'SEM_EXIGENCIA';
const ORDEM: EstadoPresenca[] = ['SEM_EXIGENCIA', 'CONFORME', 'DESCONHECIDO', 'PARCIAL', 'RISCO'];
const PESO: Record<Severidade, number> = { LOW: 1, MEDIUM: 2, HIGH: 3 };

/** Em zona de risco a presença já é o risco, com ou sem EPI e mesmo com o EPI sem verificação. */
function estadoNaZona(ppe: EstadosEpi, z: RegraZona): EstadoPresenca {
  if (z.restricted) return 'RISCO';
  if (z.requiredEpi.length === 0) return 'SEM_EXIGENCIA';
  const epi = avaliarEpi(ppe, z.requiredEpi);
  return epi === 'VIOLACAO' ? 'PARCIAL' : epi === 'INCERTO' ? 'DESCONHECIDO' : 'CONFORME';
}

/**
 * Cor da cápsula no gêmeo (B.7, item 3): o pior estado entre as zonas sobrepostas (D-32).
 * Fora de zona com exigência a cápsula fica neutra em vez de "conforme".
 */
export const estadoPresenca = (ppe: EstadosEpi, zonas: readonly RegraZona[]): EstadoPresenca =>
  zonas.map((z) => estadoNaZona(ppe, z)).reduce((pior, e) => (ORDEM.indexOf(e) > ORDEM.indexOf(pior) ? e : pior), 'SEM_EXIGENCIA');

export const PARCELAS_RISCO = ['withoutHelmet', 'withoutVest', 'withoutBoth', 'fullPpeInRiskZone', 'unverifiedInRiskZone'] as const;
export type ParcelaRisco = (typeof PARCELAS_RISCO)[number];
export type ZonaAvaliada = RegraZona & { zoneId: string; severity: Severidade };
export type Presenca<Z> = { zona: Z; estado: EstadoPresenca; parcela: ParcelaRisco | null; semVerificacao: boolean };

/**
 * Uma pessoa em um instante, em todas as zonas monitoradas onde está. Conta uma vez, na zona de pior estado; no empate,
 * na mais severa e depois na de menor código. A parcela olha os EPIs exigidos pelo conjunto das zonas: sem isso, quem está
 * sem o capacete da bancada dentro de uma zona de risco sobreposta apareceria como "EPI completo".
 */
export function avaliarPresenca<Z extends ZonaAvaliada>(ppe: EstadosEpi, zonas: readonly Z[]): Presenca<Z> | null {
  const [pior] = zonas
    .filter(zonaMonitorada)
    .map((zona) => ({ zona, estado: estadoNaZona(ppe, zona) }))
    .sort((a, b) => ORDEM.indexOf(b.estado) - ORDEM.indexOf(a.estado) || PESO[b.zona.severity] - PESO[a.zona.severity] || a.zona.zoneId.localeCompare(b.zona.zoneId));
  if (!pior) return null;
  const exigidos = [...new Set(zonas.flatMap((z) => z.requiredEpi))];
  const falta = (c: CodigoEpi) => exigidos.includes(c) && (c === 'HELMET' ? ppe.helmet : ppe.vest) === 'NOT_DETECTED';
  const semVerificacao = avaliarEpi(ppe, exigidos) === 'INCERTO';
  const parcela: ParcelaRisco | null =
    falta('HELMET') && falta('VEST') ? 'withoutBoth'
    : falta('HELMET') ? 'withoutHelmet'
    : falta('VEST') ? 'withoutVest'
    : pior.estado !== 'RISCO' ? null
    : semVerificacao ? 'unverifiedInRiskZone' : 'fullPpeInRiskZone';
  return { ...pior, parcela, semVerificacao };
}

/** Compara duas avaliações da mesma pessoa no mesmo segundo: fica a pior. */
export const presencaPior = (a: Presenca<ZonaAvaliada>, b: Presenca<ZonaAvaliada>) =>
  ORDEM.indexOf(a.estado) - ORDEM.indexOf(b.estado) || PESO[a.zona.severity] - PESO[b.zona.severity];
