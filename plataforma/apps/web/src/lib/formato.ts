const FUSO = 'America/Sao_Paulo';

const fmtData = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', second: '2-digit' });
const fmtCurto = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fmtRelativo = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto', style: 'long' });

export const data = (iso: string) => fmtData.format(new Date(iso));
export const hora = (iso: string) => fmtHora.format(new Date(iso));
export const curto = (iso: string) => fmtCurto.format(new Date(iso));
export const dataHora = (iso: string) => `${data(iso)} ${hora(iso)}`;
/** UTC legível, para conferência: 2026-12-21 18:32:05Z. */
export const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 19)}Z`;

export function relativo(iso: string, agora = Date.now()) {
  const s = Math.round((new Date(iso).getTime() - agora) / 1000);
  const a = Math.abs(s);
  if (a < 5) return 'agora';
  if (a < 60) return fmtRelativo.format(s, 'second');
  if (a < 3600) return fmtRelativo.format(Math.round(s / 60), 'minute');
  if (a < 86_400) return fmtRelativo.format(Math.round(s / 3600), 'hour');
  return fmtRelativo.format(Math.round(s / 86_400), 'day');
}

export const numero = (v: number, casas = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const pct = (v: number | null, casas = 1) => (v === null ? '—' : `${numero(v * 100, casas)}%`);
export const metros = (v: number) => `${numero(v, 2)} m`;
export const duracao = (min: number | null) => {
  if (min === null) return '—';
  if (min < 60) return `${numero(min, 0)} min`;
  if (min < 1440) return `${numero(min / 60, 1)} h`;
  return `${numero(min / 1440, 1)} dias`;
};
/** Espaço que não quebra linha: "3 h 19 min" fica inteiro em qualquer largura. */
const junto = (t: string) => t.replaceAll(' ', '\u00a0');
/** Duração em palavras, a partir de segundos: "1 h 12 min", "19 min", "menos de 1 min". */
export function tempo(s: number) {
  if (s > 0 && s < 60) return junto('menos de 1 min');
  const min = Math.round(s / 60);
  if (min < 60) return junto(`${min} min`);
  return junto(min % 60 ? `${numero(Math.floor(min / 60))} h ${min % 60} min` : `${numero(min / 60)} h`);
}
const fmtHoraMin = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
const fmtDiaMes = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' });
const fmtSemana = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, weekday: 'long' });
export const horaMin = (iso: string) => fmtHoraMin.format(new Date(iso));
export const diaMes = (iso: string) => fmtDiaMes.format(new Date(iso));
/** "quarta", "sábado": o dia da semana sem "-feira". */
export const semana = (iso: string) => fmtSemana.format(new Date(iso)).replace('-feira', '');
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const idCurto = (id: string) => id.slice(0, 8);

/** Valor para <input type="datetime-local"> no fuso do navegador, e de volta para ISO UTC. */
export function paraCampoLocal(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const deCampoLocal = (v: string) => (v ? new Date(v).toISOString() : undefined);
/** Data (sem hora) para <input type="date">, e o fim desse dia como prazo. */
export const paraCampoData = (iso: string | null) => (iso ? paraCampoLocal(iso).slice(0, 10) : '');
export const prazoDoDia = (v: string) => (v ? new Date(`${v}T23:59:00`).toISOString() : null);
