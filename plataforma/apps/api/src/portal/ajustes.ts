import {
  AJUSTES, CHAVES_AJUSTE, ChaveAjusteSchema, FiltroPrevia, horaLocal, inicioDoDia, PedidoAjuste, PedidoPreferencias, Preferencias, PREFERENCIAS_PADRAO, somarDias,
  type Ajustes, type ChaveAjuste, type PreviaAgrupamento,
} from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { Prisma } from '../gerado/prisma/client.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { agruparRegistros, lerRegistros } from './casos.ts';

type Cliente = Banco | Prisma.TransactionClient;
const HISTORICO_NA_TELA = 10;

/**
 * Valor de um ajuste no fim de um dia local (ou agora). É assim que a meta antiga continua valendo para os dias antigos:
 * uma mudança vale do dia em que foi feita em diante e nunca recalcula o passado (D-80).
 */
export async function valorAjuste(banco: Cliente, key: ChaveAjuste, dia?: string): Promise<number | null> {
  const ultima = await banco.settingChange.findFirst({
    where: { key, ...(dia && { createdAt: { lt: new Date(inicioDoDia(somarDias(dia, 1))) } }) }, orderBy: { id: 'desc' }, select: { value: true },
  });
  return ultima?.value ?? AJUSTES[key].padrao;
}
/** O mesmo que `valorAjuste` para vários dias, com uma leitura só. */
export async function valorPorDia(banco: Cliente, key: ChaveAjuste, dias: readonly string[]): Promise<(number | null)[]> {
  const mudancas = await banco.settingChange.findMany({ where: { key }, orderBy: { id: 'asc' }, select: { value: true, createdAt: true } });
  return dias.map((dia) => {
    const fim = inicioDoDia(somarDias(dia, 1));
    return mudancas.findLast((m) => m.createdAt.getTime() < fim)?.value ?? AJUSTES[key].padrao;
  });
}
/** Os ajustes que sempre têm valor. */
export const valorFixo = async (banco: Cliente, key: Exclude<ChaveAjuste, 'metaRiscoMin'>) => (await valorAjuste(banco, key))!;

export function rotasAjustes(banco: Banco) {
  const r = Router();

  r.get('/ajustes', async (req, res) => {
    const mudancas = await banco.settingChange.findMany({ orderBy: { id: 'desc' }, include: { changedBy: { select: { name: true } } } });
    res.json(Object.fromEntries(CHAVES_AJUSTE.map((chave) => {
      const { padrao, min, max, papeis } = AJUSTES[chave];
      const suas = mudancas.filter((m) => m.key === chave);
      return [chave, {
        valor: suas[0]?.value ?? padrao, padrao, min, max, podeMudar: papeis.includes(req.usuario!.role),
        historico: suas.slice(0, HISTORICO_NA_TELA).map((m) => ({ valor: m.value ?? padrao, em: m.createdAt.toISOString(), por: m.changedBy.name })),
      }];
    })) as Ajustes);
  });

  r.put('/ajustes/:chave', async (req, res) => {
    const chave = ChaveAjusteSchema.safeParse(req.params.chave).data;
    if (!chave) throw new ErroHttp(404, 'NOT_FOUND');
    const { min, max, padrao, papeis } = AJUSTES[chave];
    if (!papeis.includes(req.usuario!.role)) throw new ErroHttp(403, 'FORBIDDEN');
    const { valor } = validar(PedidoAjuste, req.body);
    if (valor !== null && (valor < min || valor > max)) throw new ErroHttp(400, 'SETTING_OUT_OF_RANGE', { min, max });
    await banco.$transaction(async (tx) => {
      // Uma mudança por vez em cada ajuste: sem isso, o "valor antigo" da auditoria poderia não ser o que valia.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ajuste:${chave}`}))`;
      const de = await valorAjuste(tx, chave);
      const para = valor ?? padrao;
      if (de === para) return;
      await tx.settingChange.create({ data: { key: chave, value: valor, changedById: req.usuario!.id } });
      await auditar(tx, req.usuario!.id, 'SETTING_UPDATE', 'Setting', chave, { de, para, voltouAoPadrao: valor === null });
    });
    res.status(204).end();
  });

  /** Quantos casos os registros de hoje virariam com outro agrupamento. Caso já resolvido conta igual nos dois, porque está congelado. */
  r.get('/ajustes/agrupamento/previa', async (req, res) => {
    const { minutos } = validar(FiltroPrevia, req.query);
    const agora = new Date();
    const registros = await lerRegistros(banco, new Date(inicioDoDia(horaLocal(agora).dia)), agora);
    const previa: PreviaAgrupamento = {
      minutos, registros: registros.length, casos: agruparRegistros(registros, minutos).length,
      casosAgora: agruparRegistros(registros, await valorFixo(banco, 'agruparMin')).length,
    };
    res.json(previa);
  });

  r.get('/preferencias', async (req, res) => {
    res.json(await lerPreferencias(banco, req.usuario!.id));
  });

  r.put('/preferencias', async (req, res) => {
    const p = validar(PedidoPreferencias, req.body);
    const userId = req.usuario!.id;
    const novas: Preferencias = { ...(await lerPreferencias(banco, userId)), ...p };
    const dados = { theme: novas.tema, blocks: novas.blocos };
    await banco.userPreference.upsert({ where: { userId }, create: { userId, ...dados }, update: dados });
    res.json(novas);
  });

  return r;
}

async function lerPreferencias(banco: Banco, userId: string): Promise<Preferencias> {
  const p = await banco.userPreference.findUnique({ where: { userId } });
  // Um bloco que deixe de existir em outra versão não pode travar a tela: nesse caso vale o padrão.
  return Preferencias.safeParse(p && { tema: p.theme, blocos: p.blocks }).data ?? PREFERENCIAS_PADRAO;
}
