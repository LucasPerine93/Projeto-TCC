// Relógio do portal aberto em um histórico: começa na hora do histórico e anda mil vezes mais devagar que o relógio de verdade.
// Assim "Hoje" é sempre o mesmo dia, a placa não aparece como parada e a ordem do que a pessoa faz continua certa.
// O mesmo texto roda na API (com `node --import`) e no navegador (dentro da página). Nada disso existe fora deste comando.

/** Precisa ser uma função fechada em si mesma: o navegador recebe o texto dela. */
export function trocarRelogio(inicio, partida) {
  const Original = globalThis.Date;
  const agora = () => Math.floor(inicio + (Original.now() - partida) / 1000);
  globalThis.Date = new Proxy(Original, {
    construct: (alvo, args, novo) => (args.length ? Reflect.construct(alvo, args, novo === globalThis.Date ? alvo : novo) : new alvo(agora())),
    apply: (alvo) => new alvo(agora()).toString(),
    get: (alvo, chave) => (chave === 'now' ? agora : Reflect.get(alvo, chave)),
  });
}

const [inicio, partida] = [Number(process.env.RELOGIO_INICIO), Number(process.env.RELOGIO_PARTIDA)];
if (inicio && partida) trocarRelogio(inicio, partida);
