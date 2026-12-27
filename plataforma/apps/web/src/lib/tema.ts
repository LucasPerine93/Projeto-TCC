import { PREFERENCIAS_PADRAO, type Tema } from '@sst/contracts';
import { useLayoutEffect } from 'react';
import { create } from 'zustand';

const CHAVE = 'tema';
const lembrado = (): Tema => {
  try {
    return localStorage.getItem(CHAVE) === 'escuro' ? 'escuro' : PREFERENCIAS_PADRAO.tema;
  } catch {
    return PREFERENCIAS_PADRAO.tema;
  }
};

/** O tema em uso. A escolha mora na conta da pessoa; o navegador só lembra a última, para a página não piscar ao abrir. */
export const useTema = create<{ tema: Tema; definir: (t: Tema) => void }>((set) => ({
  tema: lembrado(),
  definir: (tema) => {
    try {
      localStorage.setItem(CHAVE, tema);
    } catch {
      // Navegação privada sem armazenamento: o tema vale só até fechar a página.
    }
    set({ tema });
  },
}));

/** Liga o tema enquanto uma tela do portal estiver aberta. O site não tem tema claro. */
export function useTemaDoPortal() {
  const tema = useTema((s) => s.tema);
  useLayoutEffect(() => {
    document.documentElement.dataset.tema = tema;
    return () => {
      delete document.documentElement.dataset.tema;
    };
  }, [tema]);
  return tema;
}
