// Junta as fotos em ocorrências e dá a elas nomes fáceis de ler.
const JUNTAR_MS = 5 * 60 * 1000;

/** Nome na tela para cada tipo gravado no banco. */
const NOMES = {
  "Operario na area de risco": "Na área de risco",
  "Sem capacete e colete": "Sem capacete e sem colete",
  "Operario seguro": "Com capacete e colete",
};
export const nomeTipo = (tipo) => NOMES[tipo] ?? tipo;
export const ehRisco = (tipo) => tipo === "Operario na area de risco";
export const nivelTipo = (tipo) => (tipo === "Operario seguro" ? "ok" : ehRisco(tipo) || tipo === "Sem capacete e colete" ? "perigo" : "alerta");

/**
 * A placa grava uma foto a cada 20 segundos enquanto o problema continua. Aqui, fotos do mesmo tipo com até 5 minutos
 * entre uma e outra viram uma ocorrência só. Recebe os registros do mais novo para o mais antigo e devolve na mesma ordem.
 */
export function agrupar(registros) {
  const grupos = [];
  const abertos = new Map();
  for (const r of registros) {
    const quando = new Date(r.timestamp).getTime();
    const g = abertos.get(r.tipo_infracao);
    if (g && g.inicio - quando <= JUNTAR_MS) {
      g.fotos.push(r);
      g.inicio = quando;
    } else {
      const novo = { tipo: r.tipo_infracao, inicio: quando, fim: quando, fotos: [r] };
      grupos.push(novo);
      abertos.set(r.tipo_infracao, novo);
    }
  }
  return grupos;
}

const DIA = { day: "2-digit", month: "2-digit" };
const inicioDoDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const diasAtras = (ms) => Math.round((inicioDoDia(new Date()) - inicioDoDia(new Date(ms))) / 86400000);

export function nomeDia(ms) {
  const n = diasAtras(ms);
  if (n === 0) return "Hoje";
  if (n === 1) return "Ontem";
  return new Date(ms).toLocaleDateString("pt-BR", { weekday: "long", ...DIA });
}
export const hora = (ms) => new Date(ms).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
export const quando = (ms) => (diasAtras(ms) === 0 ? hora(ms) : `${diasAtras(ms) === 1 ? "ontem" : new Date(ms).toLocaleDateString("pt-BR", DIA)}, ${hora(ms)}`);

export function duracao(g) {
  const s = Math.round((g.fim - g.inicio) / 1000);
  if (s === 0) return "menos de 20 s";
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}
export const plural = (n, um, varios) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
