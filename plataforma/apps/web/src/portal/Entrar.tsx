import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useEntrar, useSessao } from '@/api/consultas.ts';
import { Button } from '@/ui/button.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso } from '@/ui/marcas.tsx';
import { Marca } from '@/ui/Marca.tsx';
import { useTemaDoPortal } from '@/lib/tema.ts';

/** Planta do piso de 6 × 8 m em linhas finas: a ideia do sistema, sem nenhum dado real. */
function PlantaIlustrada() {
  const m = 40; // px por metro
  const L = 6, C = 8;
  return (
    <figure className="flex h-full flex-col items-center justify-center gap-4">
      <svg viewBox={`-40 -24 ${L * m + 64} ${C * m + 56}`} className="h-auto w-full max-w-[360px]" role="img" aria-label="Ilustração: planta de um piso de 6 por 8 metros com três zonas e a posição de duas pessoas, em metros.">
        <g stroke="var(--color-linha)" strokeWidth="1">
          {Array.from({ length: L + 1 }, (_, i) => <line key={`x${i}`} x1={i * m} y1={0} x2={i * m} y2={C * m} />)}
          {Array.from({ length: C + 1 }, (_, i) => <line key={`z${i}`} x1={0} y1={i * m} x2={L * m} y2={i * m} />)}
        </g>
        <g fill="var(--color-texto-secundario)" fontFamily="var(--font-mono)" fontSize="9">
          {Array.from({ length: L + 1 }, (_, i) => <text key={`tx${i}`} x={i * m} y={-8} textAnchor="middle">{i}</text>)}
          {Array.from({ length: C + 1 }, (_, i) => <text key={`tz${i}`} x={-10} y={i * m + 3} textAnchor="end">{i}</text>)}
          <text x={L * m + 14} y={-8}>x m</text>
          <text x={-10} y={C * m + 18} textAnchor="end">z m</text>
        </g>
        <g fill="var(--color-texto)" fillOpacity="0.04" stroke="var(--color-texto-secundario)" strokeWidth="1">
          <rect x={0.25 * m} y={0.25 * m} width={5.5 * m} height={2 * m} />
          <rect x={0.25 * m} y={3 * m} width={2.5 * m} height={4.5 * m} />
          <path d={`M${3.5 * m} ${3.5 * m} L${5.75 * m} ${3.5 * m} L${5.75 * m} ${7.5 * m} L${3.25 * m} ${7.5 * m} L${3.25 * m} ${5 * m} Z`} />
        </g>
        <g fill="var(--color-texto)">
          <circle cx={1.6 * m} cy={5.1 * m} r="4" />
          <circle cx={4.3 * m} cy={1.2 * m} r="4" />
        </g>
        <g fill="var(--color-texto-secundario)" fontFamily="var(--font-mono)" fontSize="9">
          <text x={1.6 * m} y={5.1 * m - 10} textAnchor="middle">x 1,60 z 5,10</text>
          <text x={4.3 * m} y={1.2 * m + 18} textAnchor="middle">x 4,30 z 1,20</text>
        </g>
      </svg>
      <figcaption className="dado text-texto-secundario">ilustração · piso de 6 × 8 m</figcaption>
    </figure>
  );
}

export function Entrar() {
  const tema = useTemaDoPortal();
  const { data: usuario } = useSessao();
  const [busca] = useSearchParams();
  const navegar = useNavigate();
  const entrar = useEntrar();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [faltando, setFaltando] = useState(false);
  const destino = busca.get('para')?.startsWith('/app') ? busca.get('para')! : '/app';

  if (usuario) return <Navigate to={destino} replace />;

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !senha) {
      setFaltando(true);
      return;
    }
    setFaltando(false);
    entrar.mutate({ email: email.trim(), senha }, { onSuccess: () => navegar(destino, { replace: true }) });
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16">
        <p className="flex items-center gap-2.5 text-[0.9375rem] font-semibold">
          <Marca fundo={tema} />
        </p>
        <div className="w-full max-w-[360px] py-16">
          <h1 className="titulo text-[1.75rem] leading-tight">Entrar no portal</h1>
          <p className="mt-2 text-sm text-texto-secundario">Acompanhamento e tratativa dos eventos observados pela placa de borda.</p>
          <form onSubmit={enviar} className="mt-8 space-y-5" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={entrar.isError || (faltando && !email.trim()) || undefined} aria-describedby={entrar.isError || faltando ? 'erro-login' : undefined} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha">Senha</Label>
              <Input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} aria-invalid={entrar.isError || undefined} aria-describedby={entrar.isError ? 'erro-login' : undefined} />
            </div>
            <div aria-live="polite" id="erro-login">
              {faltando ? <Aviso tom="erro">Preencha o e-mail e a senha.</Aviso> : entrar.isError && <Aviso tom="erro">{mensagemErro(entrar.error)}</Aviso>}
            </div>
            <Button type="submit" className="w-full" disabled={entrar.isPending} aria-busy={entrar.isPending}>
              {entrar.isPending ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
          {import.meta.env.DEV && (
            <p className="mt-6 text-xs text-texto-secundario">Desenvolvimento: os usuários de demonstração estão em <code className="dado">plataforma/.env.example</code>.</p>
          )}
        </div>
        <p className="max-w-[52ch] text-xs text-texto-secundario">
          Ferramenta complementar de apoio ao monitoramento da segurança do trabalho. Não é dispositivo de segurança e não substitui inspeção nem treinamento.
        </p>
      </div>
      <div className="hidden border-l border-linha bg-superficie px-12 lg:block">
        <PlantaIlustrada />
      </div>
    </main>
  );
}
