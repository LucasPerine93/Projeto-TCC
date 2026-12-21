import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

export function ErroRota() {
  const erro = useRouteError();
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="font-serif text-[1.75rem]">Algo deu errado nesta tela</h1>
      <p className="mt-2 text-sm text-texto-secundario">
        {isRouteErrorResponse(erro) ? `${erro.status} ${erro.statusText}` : 'Um erro inesperado interrompeu a página. Os dados no servidor não foram afetados.'}
      </p>
      <Link to="/app" className="mt-6 inline-block underline">Voltar para a visão geral</Link>
    </main>
  );
}
