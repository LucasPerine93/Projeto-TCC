import { PedidoStatusInteresse, TAMANHO_INICIO_MENSAGEM, type InteressadoDetalhe, type InteressadoResumo } from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { idValido } from './eventos.ts';
import { exigirPapel } from './sessao.ts';

const ENTIDADE = 'Interessado';

/** Começo da mensagem para a lista, cortado em palavra inteira quando dá. */
export function inicioMensagem(mensagem: string) {
  const plana = mensagem.replace(/\s+/g, ' ').trim();
  if (plana.length <= TAMANHO_INICIO_MENSAGEM) return plana;
  const corte = plana.slice(0, TAMANHO_INICIO_MENSAGEM);
  const espaco = corte.lastIndexOf(' ');
  return `${(espaco > TAMANHO_INICIO_MENSAGEM * 0.6 ? corte.slice(0, espaco) : corte).trimEnd()}…`;
}

/**
 * Painel "Interessados": só o papel ADMIN. A auditoria guarda quem leu, alterou ou apagou e o id do
 * contato; nunca nome, e-mail ou mensagem.
 */
export function rotasInteressados(banco: Banco) {
  const r = Router();
  const admin = exigirPapel('ADMIN');

  r.get('/interessados', admin, async (req, res) => {
    const linhas = await banco.interessado.findMany({ orderBy: { createdAt: 'desc' }, take: 1000 });
    await auditar(banco, req.usuario!.id, 'INTEREST_LIST', ENTIDADE, null, { quantidade: linhas.length });
    const itens: InteressadoResumo[] = linhas.map((l) => ({
      id: l.id, createdAt: l.createdAt.toISOString(), nome: l.name, empresa: l.organization, inicio: inicioMensagem(l.message), status: l.status,
    }));
    res.json(itens);
  });

  r.get('/interessados/:id', admin, async (req, res) => {
    const id = idValido(req.params.id);
    const l = await banco.interessado.findUnique({ where: { id } });
    if (!l) throw new ErroHttp(404, 'NOT_FOUND');
    await auditar(banco, req.usuario!.id, 'INTEREST_VIEW', ENTIDADE, id);
    const detalhe: InteressadoDetalhe = {
      id: l.id, createdAt: l.createdAt.toISOString(), nome: l.name, email: l.email, empresa: l.organization, mensagem: l.message,
      status: l.status, respondidoEm: l.answeredAt?.toISOString() ?? null, versaoAviso: l.noticeVersion,
    };
    res.json(detalhe);
  });

  /** Marca como respondido ou volta para novo (caso tenha sido marcado por engano). */
  r.patch('/interessados/:id', admin, async (req, res) => {
    const id = idValido(req.params.id);
    const { status } = validar(PedidoStatusInteresse, req.body);
    await banco.$transaction(async (tx) => {
      const { count } = await tx.interessado.updateMany({
        where: { id }, data: { status, answeredAt: status === 'RESPONDIDO' ? new Date() : null },
      });
      if (!count) throw new ErroHttp(404, 'NOT_FOUND');
      await auditar(tx, req.usuario!.id, 'INTEREST_UPDATE', ENTIDADE, id, { status });
    });
    res.status(204).end();
  });

  r.delete('/interessados/:id', admin, async (req, res) => {
    const id = idValido(req.params.id);
    await banco.$transaction(async (tx) => {
      const { count } = await tx.interessado.deleteMany({ where: { id } });
      if (!count) throw new ErroHttp(404, 'NOT_FOUND');
      await auditar(tx, req.usuario!.id, 'INTEREST_DELETE', ENTIDADE, id);
    });
    res.status(204).end();
  });
  return r;
}
