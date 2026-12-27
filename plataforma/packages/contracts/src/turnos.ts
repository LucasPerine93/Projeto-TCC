/**
 * Turnos do portal. Este é o único lugar do código que os define: a API, o histórico simulado e as telas leem daqui.
 * Horas cheias, no fuso do site. O que não está em TURNOS é "fora do turno".
 */
export const FUSO_SITE = 'America/Sao_Paulo';
export const TURNOS = [
  { id: 'manha', rotulo: 'Manhã', inicioH: 6, fimH: 12 },
  { id: 'tarde', rotulo: 'Tarde', inicioH: 12, fimH: 18 },
] as const;
export type Turno = (typeof TURNOS)[number]['id'] | 'fora';
export const IDS_TURNO: readonly Turno[] = [...TURNOS.map((t) => t.id), 'fora'];
export const ROTULO_TURNO = { ...Object.fromEntries(TURNOS.map((t) => [t.id, t.rotulo])), fora: 'Fora do turno' } as Record<Turno, string>;

/** Turno de uma hora local de 0 a 23. O fim não pertence ao turno: 12h já é tarde. */
export const turnoDaHora = (hora: number): Turno => TURNOS.find((t) => hora >= t.inicioH && hora < t.fimH)?.id ?? 'fora';

/** Tempo que a placa observa em um dia normal: as horas dos turnos, ou as do turno filtrado. */
export function segundosNormais(turno?: Turno): number {
  const dosTurnos = TURNOS.reduce((s, t) => s + t.fimH - t.inicioH, 0);
  const t = TURNOS.find((x) => x.id === turno);
  return (turno === 'fora' ? 24 - dosTurnos : t ? t.fimH - t.inicioH : dosTurnos) * 3600;
}
/** Dia com menos do que isso do tempo normal fica listrado e fora das médias (D-93). */
export const MINIMO_DIA_COMPLETO = 0.7;

/** Feriados nacionais de data fixa. Os móveis (Carnaval, Sexta-feira Santa, Corpus Christi) ficam de fora. */
const FERIADOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);
/** Dia útil (AAAA-MM-DD): segunda a sexta, fora de feriado nacional de data fixa. */
export function diaDeOperacao(dia: string): boolean {
  const semana = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return semana !== 0 && semana !== 6 && !FERIADOS.has(dia.slice(5));
}

/** Os últimos `n` dias úteis até `dia`, do mais antigo para o mais novo. O próprio dia entra se for útil. */
export function ultimosDiasUteis(dia: string, n: number): string[] {
  const dias: string[] = [];
  for (let d = dia; dias.length < n; d = somarDias(d, -1)) if (diaDeOperacao(d)) dias.unshift(d);
  return dias;
}

export const somarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Meia-noite local de um dia, em ms. O fuso do site tem diferença de horas cheias para UTC. */
export function inicioDoDia(dia: string): number {
  const utc = Date.parse(`${dia}T00:00:00Z`);
  for (let h = -14; h <= 14; h++) {
    const l = horaLocal(utc + h * 3_600_000);
    if (l.dia === dia && l.hora === 0) return utc + h * 3_600_000;
  }
  throw new Error(`sem meia-noite local em ${dia}`);
}

const partes = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_SITE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Dia (AAAA-MM-DD), hora e minuto no fuso do site. */
export function horaLocal(instante: number | Date): { dia: string; hora: number; minuto: number } {
  const p = Object.fromEntries(partes.formatToParts(instante).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}
