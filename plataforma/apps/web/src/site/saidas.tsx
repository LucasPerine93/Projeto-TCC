import type { ReactNode } from 'react';
import { Link } from 'react-router';

type P = { className?: string; children: ReactNode };
export const AbrirTcc = ({ children, ...r }: P) => <a href="/tcc.pdf" type="application/pdf" {...r}>{children}</a>;
export const EntrarNoPortal = ({ children, ...r }: P) => <Link to="/app/entrar" {...r}>{children}</Link>;
