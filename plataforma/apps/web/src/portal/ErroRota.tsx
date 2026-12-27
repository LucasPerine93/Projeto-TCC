import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

export function ErroRota() {
  const erro = useRouteError();
  return (
    <main className="mx-auto max-w-xl px-6 py-24 text-sm">
      <h1 className="text-xl font-semibold">Esta tela parou de funcionar</h1>
      <p className="mt-2 text-texto-secundario">
        {isRouteErrorResponse(erro) ? `${erro.status} ${erro.statusText}` : 'Os dados no servidor não foram afetados.'}
      </p>
      <p className="mt-4 flex gap-5">
        <button type="button" className="min-h-11 cursor-pointer underline" onClick={() => location.reload()}>Tentar de novo</button>
        <Link to="/app" className="flex min-h-11 items-center underline">Voltar ao Painel</Link>
      </p>
    </main>
  );
}
