import { createHash } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';

/** Para segredos longos e aleatórios (tokens de dispositivo e de sessão). Senhas usam argon2id. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
/** O padrão da biblioteca é argon2id. */
export const hashSenha = (senha: string) => hash(senha);
export const conferirSenha = (senhaHash: string, senha: string) => verify(senhaHash, senha);
