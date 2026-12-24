import { createHash } from 'node:crypto';
import { CAMPO_ARMADILHA, PedidoInteresse, VERSAO_AVISO_INTERESSE } from '@sst/contracts';
import express, { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Logger } from 'pino';
import type { Banco } from '../banco.ts';
import { conferirOrigem } from '../portal/sessao.ts';
import { validar } from '../validar.ts';

/** Envios aceitos por IP em uma janela de 1 hora. A escola tem muita gente na mesma rede. */
export const LIMITE_INTERESSE_PADRAO = 30;
export const JANELA_INTERESSE_MS = 60 * 60_000;

/** Lê INTERESSE_LIMITE_HORA; valor ausente ou inválido usa o padrão. */
export function limiteInteresseDoAmbiente(valor = process.env.INTERESSE_LIMITE_HORA) {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : LIMITE_INTERESSE_PADRAO;
}

/** Até 12 meses (prazo provisório, DECISOES.md D-64). */
export const MESES_RETENCAO_INTERESSE = 12;

export function limiteRetencaoInteresse(agora = new Date()) {
  const limite = new Date(agora);
  limite.setMonth(limite.getMonth() - MESES_RETENCAO_INTERESSE);
  return limite;
}

/** Apaga de vez os contatos com mais de 12 meses. Devolve quantos foram apagados. */
export async function apagarInteressadosVencidos(banco: Banco, agora = new Date()) {
  const { count } = await banco.interessado.deleteMany({ where: { createdAt: { lt: limiteRetencaoInteresse(agora) } } });
  return count;
}

/**
 * Formulário público do site. Sem sessão. O IP só serve de chave do limite de envios: vira SHA-256 e
 * fica na memória do processo por até 1 hora; nunca vai para o banco nem para o log.
 */
export function rotasInteresse(banco: Banco, { origens, limite, log }: { origens: readonly string[]; limite: number; log: Logger }) {
  const r = Router();
  let barrados = 0;
  const limitador = rateLimit({
    windowMs: JANELA_INTERESSE_MS,
    limit: limite,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => createHash('sha256').update(`interesse|${ipKeyGenerator(req.ip ?? '')}`).digest('hex'),
    handler: (_req, res) => void res.status(429).json({ error: 'RATE_LIMITED' }),
  });

  r.post('/', conferirOrigem(origens), limitador, express.json({ limit: '8kb' }), async (req, res) => {
    const pedido = validar(PedidoInteresse, req.body);
    // Campo-armadilha preenchido: robô. Responde igual ao sucesso para não ensinar o robô, e não grava nada.
    // O log leva só a contagem; o logger da aplicação, e não o do pedido, para não carregar cabeçalhos.
    if (pedido[CAMPO_ARMADILHA]) {
      barrados += 1;
      log.info({ interesseBarrados: barrados }, 'formulário de interesse: envio barrado pelo campo-armadilha');
      return void res.status(201).json({ status: 'RECEBIDO' });
    }
    await banco.interessado.create({
      data: {
        name: pedido.nome, email: pedido.email, organization: pedido.empresa ?? null, message: pedido.mensagem,
        consentAt: new Date(), noticeVersion: VERSAO_AVISO_INTERESSE,
      },
    });
    res.status(201).json({ status: 'RECEBIDO' });
  });
  return r;
}
