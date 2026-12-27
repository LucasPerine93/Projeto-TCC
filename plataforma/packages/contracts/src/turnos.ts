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

const partes = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_SITE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Dia (AAAA-MM-DD), hora e minuto no fuso do site. */
export function horaLocal(instante: number | Date): { dia: string; hora: number; minuto: number } {
  const p = Object.fromEntries(partes.formatToParts(instante).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}
