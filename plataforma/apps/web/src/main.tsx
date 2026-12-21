import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { ErroApi } from './api/cliente.ts';
import { roteador } from './rotas.tsx';
import { Toaster } from './ui/sonner.tsx';
import './estilo.css';

const qc = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Erros de permissão ou ausência não melhoram com nova tentativa.
      retry: (n, e) => !(e instanceof ErroApi && [401, 403, 404].includes(e.status)) && n < 2,
      refetchOnWindowFocus: true,
    },
  },
});

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <RouterProvider router={roteador} />
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
);
