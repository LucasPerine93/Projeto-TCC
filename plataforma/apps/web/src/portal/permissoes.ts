import { PAPEIS_TRATATIVA, type Usuario } from '@sst/contracts';

// Espelho das regras do servidor, só para esconder o que a API já recusa. A autorização real é no backend.
export const podeTratar = (u: Usuario | null | undefined) => !!u && PAPEIS_TRATATIVA.includes(u.role);
export const ehAdmin = (u: Usuario | null | undefined) => u?.role === 'ADMIN';
