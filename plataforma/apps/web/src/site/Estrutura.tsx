import { cn } from 'cn';
import { Menu, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { Marca } from '@/ui/Marca.tsx';
import { TCC_PRONTO } from './contato.ts';
import { useMalha } from './malha.ts';
import { PontoFinal } from './PontoFinal.tsx';
import { AbrirTcc, EntrarNoPortal } from './saidas.tsx';

export const LARGURA = 'mx-auto w-full max-w-[1280px] px-6';
const ITEM = 'inline-flex min-h-11 items-center text-menu hover:text-texto aria-[current=page]:font-semibold aria-[current=page]:text-texto';

export function Cabecalho() {
  const [aberto, setAberto] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setAberto(false), [pathname]);
  const itens = (
    <>
      <NavLink to="/como-funciona" className={ITEM}>Como funciona</NavLink>
      <NavLink to="/privacidade" className={ITEM}>Privacidade e limites</NavLink>
    </>
  );
  return (
    <header data-tema="escuro" className="fora-do-filme sticky top-0 z-20 bg-superficie">
      <div className={cn(LARGURA, 'flex h-16 items-center gap-7')}>
        <Link to="/" className="flex min-h-11 items-center" aria-label="Confere, início"><Marca className="h-6 w-auto" /></Link>
        <nav aria-label="Site" className="hidden flex-1 gap-7 md:flex">{itens}</nav>
        <EntrarNoPortal className={cn(ITEM, 'max-md:hidden')}>Entrar no portal</EntrarNoPortal>
        <Link to="/contato" className="inline-flex min-h-11 items-center rounded-sm bg-sinal px-4 font-semibold whitespace-nowrap text-[#16191b] hover:bg-[#ffbb1f] max-md:ml-auto">Fale com a gente</Link>
        <button type="button" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} aria-label="Menu" className="-mr-2.5 -ml-4 inline-flex size-11 items-center justify-center md:hidden">
          {aberto ? <X aria-hidden className="size-6" strokeWidth={1.75} /> : <Menu aria-hidden className="size-6" strokeWidth={1.75} />}
        </button>
      </div>
      {aberto && <nav aria-label="Menu" className="flex flex-col border-t px-6 py-2 md:hidden">{itens}<EntrarNoPortal className={ITEM}>Entrar no portal</EntrarNoPortal></nav>}
    </header>
  );
}

export function Rodape() {
  return (
    <footer data-tema="escuro" className="fora-do-filme relative z-10 bg-superficie text-[0.9375rem] text-menu">
      <div className={cn(LARGURA, 'flex flex-wrap items-center gap-x-7 py-4')}>
        <p className="min-w-[260px] flex-1 py-2">Trabalho de Conclusão de Curso, UNASP, Engenheiro Coelho, SP, <span className="whitespace-nowrap">2027<PontoFinal /></span></p>
        <Link to="/contato" className={cn(ITEM, 'underline')}>Contato</Link>
        {TCC_PRONTO && <AbrirTcc className={cn(ITEM, 'underline')}>TCC (PDF)</AbrirTcc>}
        <Link to="/privacidade" className={cn(ITEM, 'underline')}>Privacidade</Link>
      </div>
    </footer>
  );
}

/** Página clara, com o mesmo cabeçalho. `aberta`: o conteúdo fica direto no papel, sem a sala em volta. */
export function Pagina({ titulo, aberta, children }: { titulo: string; aberta?: boolean; children: ReactNode }) {
  useMalha();
  const { hash } = useLocation();
  useEffect(() => {
    document.title = `${titulo} · Confere`;
    const alvo = hash && document.getElementById(hash.slice(1));
    if (alvo) alvo.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [titulo, hash]);
  return (
    <div data-tema="claro" className="papel papel-pagina flex min-h-svh flex-col">
      <Cabecalho />
      <main className={cn(LARGURA, 'flex-1 py-10 text-[1.0625rem] lg:py-14')}>
        <div className={aberta ? undefined : 'sala relative'}>
          <h1 className="titulo text-[clamp(2rem,3.4vw,2.875rem)] leading-[1.12]">{titulo}</h1>
          {children}
        </div>
      </main>
      <Rodape />
    </div>
  );
}
