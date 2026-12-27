import express, { Router } from 'express';
import type { Banco } from '../banco.ts';
import type { Barramento } from '../tempo-real/barramento.ts';
import { canalSse } from '../tempo-real/sse.ts';
import { rotasAnalise } from './analise.ts';
import { rotasAuditoria } from './auditoria-rotas.ts';
import { rotasAjustes } from './ajustes.ts';
import { rotasCasos } from './casos.ts';
import { rotasEventos } from './eventos.ts';
import { rotasGemeo } from './gemeo.ts';
import { rotasIncidentes } from './incidentes.ts';
import { rotasIndicadores } from './indicadores.ts';
import { rotasInteressados } from './interessados.ts';
import { rotasPainel } from './painel.ts';
import { rotasRelatorios } from './relatorios.ts';
import { rotasRisco } from './risco.ts';
import { autenticarUsuario, conferirOrigem } from './sessao.ts';
import { rotasDispositivos } from './dispositivos.ts';
import { rotasZonas } from './zonas.ts';

export type OpcoesPortal = { origens: readonly string[]; pulsoSseMs?: number };

export function rotasPortal(banco: Banco, barramento: Barramento, { origens, pulsoSseMs }: OpcoesPortal) {
  const r = Router();
  r.use(autenticarUsuario(banco));
  r.use(conferirOrigem(origens));
  r.use(express.json({ limit: '32kb' }));
  r.get('/tempo-real', canalSse(barramento, pulsoSseMs));
  r.use(rotasDispositivos(banco));
  r.use(rotasEventos(banco));
  r.use(rotasCasos(banco, barramento));
  r.use(rotasIncidentes(banco, barramento));
  r.use(rotasIndicadores(banco));
  r.use(rotasRisco(banco));
  r.use(rotasPainel(banco));
  r.use(rotasAnalise(banco));
  r.use(rotasAjustes(banco));
  r.use(rotasRelatorios(banco));
  r.use(rotasAuditoria(banco));
  r.use(rotasGemeo(banco));
  r.use(rotasZonas(banco, barramento));
  r.use(rotasInteressados(banco));
  return r;
}
