import type { z } from 'zod';
import { ErroHttp } from './erros.ts';

/** Valida com zod e responde 400 SCHEMA_INVALID com o caminho de cada problema. */
export function validar<T extends z.ZodType>(schema: T, dado: unknown): z.infer<T> {
  const r = schema.safeParse(dado);
  if (!r.success) throw new ErroHttp(400, 'SCHEMA_INVALID', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  return r.data;
}
