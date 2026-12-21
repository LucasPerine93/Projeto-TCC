import { Link } from 'react-router';
import { buttonVariants } from '@/ui/button.tsx';
import { Marca } from '@/ui/Marca.tsx';

// Provisória: o site institucional com a experiência 3D é a Fase 6.
export function Inicio() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center px-6 py-24">
      <p className="mb-10 flex items-center gap-2.5 font-semibold"><Marca className="size-5" /> SST Edge</p>
      <h1 className="font-serif text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.02] tracking-[-0.02em]">Do pixel ao piso.</h1>
      <p className="mt-6 max-w-[60ch] text-texto-secundario">
        Apoio ao monitoramento de capacete e colete por visão computacional na borda, com a posição em metros no piso. O site completo entra numa fase posterior do projeto.
      </p>
      <div className="mt-10">
        <Link to="/app" className={buttonVariants()}>Entrar no portal</Link>
      </div>
    </main>
  );
}
