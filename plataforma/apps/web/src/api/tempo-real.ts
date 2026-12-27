import type { DispositivoSaude, EventoResumo, Gemeo, LoteRastroPortal } from '@sst/contracts';
import { rastrosAoVivo } from '@/cena3d/rastros.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { create } from 'zustand';
import { chaves } from './consultas.ts';

export type EstadoCanal = 'conectando' | 'ao-vivo' | 'reconectando';

type TempoReal = {
  canal: EstadoCanal;
  /** Eventos chegados pelo canal desde a abertura da página, mais novos primeiro (até 50). */
  chegados: EventoResumo[];
  definirCanal: (c: EstadoCanal) => void;
  receber: (e: EventoResumo) => void;
};

export const useTempoReal = create<TempoReal>((set) => ({
  canal: 'conectando',
  chegados: [],
  definirCanal: (canal) => set({ canal }),
  receber: (e) => set((s) => ({ chegados: [e, ...s.chegados.filter((x) => x.eventId !== e.eventId)].slice(0, 50) })),
}));

/** Abre o canal SSE uma vez, dentro do portal. O navegador reconecta sozinho. */
export function useCanalTempoReal(ativo: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!ativo) return;
    const { definirCanal, receber } = useTempoReal.getState();
    // O painel é recalculado no servidor. Eventos em rajada viram um pedido só, no máximo um a cada 3 s.
    let espera: ReturnType<typeof setTimeout> | undefined;
    const atualizarPainel = () => {
      espera ??= setTimeout(() => {
        espera = undefined;
        for (const chave of ['painel', 'casos', 'caso']) void qc.invalidateQueries({ queryKey: [chave] });
      }, 3000);
    };
    const fonte = new EventSource('/api/v1/portal/tempo-real');
    fonte.onopen = () => definirCanal('ao-vivo');
    fonte.onerror = () => definirCanal('reconectando');
    fonte.addEventListener('evento', (m) => {
      const e = JSON.parse(m.data) as EventoResumo;
      receber(e);
      // Gêmeo: ocorrência confirmada colore a zona até chegar o encerramento correspondente.
      qc.setQueryData<Gemeo>(chaves.gemeo, (g) => {
        if (!g) return g;
        if (e.eventType === 'EVENT_RESOLVED') return { ...g, abertos: g.abertos.filter((x) => x.eventId !== e.relatedEventId) };
        if (e.eventType === 'PPE_MISSING' || e.eventType === 'ZONE_INTRUSION') return { ...g, abertos: [e, ...g.abertos.filter((x) => x.eventId !== e.eventId)] };
        return g;
      });
      atualizarPainel();
    });
    fonte.addEventListener('dispositivo', (m) => {
      const d = JSON.parse(m.data) as DispositivoSaude;
      const trocar = (lista: DispositivoSaude[]) => lista.map((x) => (x.id === d.id ? d : x));
      qc.setQueryData<DispositivoSaude[]>(chaves.dispositivos, (l) => l && trocar(l));
    });
    fonte.addEventListener('rastro', (m) => {
      const l = JSON.parse(m.data) as LoteRastroPortal;
      rastrosAoVivo.receber(l.deviceId, l.amostras);
    });
    fonte.addEventListener('zona', () => {
      for (const queryKey of [chaves.zonas, chaves.planta, chaves.gemeo, ['zona-versoes']]) void qc.invalidateQueries({ queryKey });
    });
    fonte.addEventListener('incidente', () => {
      void qc.invalidateQueries({ queryKey: ['incidentes'] });
      void qc.invalidateQueries({ queryKey: ['incidente'] });
      atualizarPainel();
    });
    fonte.addEventListener('caso', atualizarPainel);
    return () => {
      fonte.close();
      clearTimeout(espera);
      definirCanal('conectando');
    };
  }, [ativo, qc]);
}
