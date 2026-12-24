import { ROTULO_STATUS_ACAO, ROTULO_TIPO_ACAO, type EpiAssessment, type EventType } from '@sst/contracts';
import { ArrowRight } from 'lucide-react';
import { EstadoEpi, SeloOrigem, SeveridadeMarca, StatusIncidenteMarca, TipoEvento } from '@/ui/marcas.tsx';

/**
 * Seção 7: o portal real em miniatura, montado com os mesmos componentes das telas do portal.
 * Conteúdo de demonstração, com o selo "dados simulados" à vista.
 */

type Linha = { hora: string; tipo: EventType; zona: string; capacete: EpiAssessment; colete: EpiAssessment; vinculado: boolean };
const LINHAS: Linha[] = [
  { hora: '14:02:11', tipo: 'ZONE_INTRUSION', zona: 'Z03 Entorno da máquina', capacete: 'NOT_DETECTED', colete: 'PRESENT', vinculado: true },
  { hora: '14:02:19', tipo: 'EVENT_RESOLVED', zona: 'Z03 Entorno da máquina', capacete: 'NOT_DETECTED', colete: 'PRESENT', vinculado: true },
  { hora: '13:47:52', tipo: 'INDETERMINATE', zona: 'Z02 Bancada de montagem', capacete: 'UNKNOWN', colete: 'PRESENT', vinculado: false },
];

const ACOES = [
  { tipo: 'INSPECTION', texto: 'Conferir a sinalização de uso de capacete no acesso à Z03', status: 'PENDING', prazo: '23/12' },
  { tipo: 'GUIDANCE', texto: 'Orientar a equipe do turno sobre o capacete na Z03', status: 'DONE', prazo: '22/12' },
] as const;

export function MockupPortal() {
  return (
    <figure className="m-0">
      <div className="overflow-hidden rounded-md border border-linha bg-grafite text-sm">
        <div className="flex h-10 items-center justify-between gap-3 border-b border-linha px-4">
          <span className="min-w-0 truncate font-mono text-xs text-texto-secundario">/app/incidentes/INC-0007</span>
          <SeloOrigem className="shrink-0" />
        </div>
        <div className="grid gap-px bg-linha md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          <section aria-label="Linha do tempo" className="bg-superficie">
            <h3 className="flex h-11 items-center border-b border-linha px-4 text-[0.9375rem] font-semibold">Linha do tempo</h3>
            <ul className="divide-y divide-linha">
              {LINHAS.map((l) => (
                <li key={l.hora} className="grid gap-1.5 px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <TipoEvento tipo={l.tipo} />
                    <span className="dado text-texto">{l.hora}</span>
                  </div>
                  <span className="text-[0.8125rem] text-texto-secundario">{l.zona}</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]">
                    <EstadoEpi estado={l.capacete} epi="Capacete" curto comNome />
                    <EstadoEpi estado={l.colete} epi="Colete" curto comNome />
                  </div>
                  {l.vinculado && <span className="text-[0.8125rem] text-texto-secundario">No incidente INC-0007</span>}
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="Incidente" className="bg-superficie">
            <h3 className="flex h-11 items-center border-b border-linha px-4 text-[0.9375rem] font-semibold">Incidente INC-0007</h3>
            <div className="grid gap-4 p-4">
              <p className="titulo text-xl leading-snug text-balance">Entrada na zona de risco sem capacete</p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[0.8125rem]">
                <dt className="text-texto-secundario">Severidade</dt>
                <dd><SeveridadeMarca severidade="HIGH" /></dd>
                <dt className="text-texto-secundario">Situação</dt>
                <dd><StatusIncidenteMarca status="IN_PROGRESS" /></dd>
                <dt className="text-texto-secundario">Eventos</dt>
                <dd>2 vinculados</dd>
              </dl>
              <div>
                <p className="mb-2 text-[0.8125rem] text-texto-secundario">Ações corretivas</p>
                <ul className="divide-y divide-linha rounded-sm border border-linha">
                  {ACOES.map((a) => (
                    <li key={a.texto} className="grid gap-1 px-3 py-2.5">
                      <span className="font-medium">{ROTULO_TIPO_ACAO[a.tipo]}</span>
                      <span className="text-[0.8125rem] text-texto-secundario">{a.texto}</span>
                      <span className="text-[0.8125rem] text-texto-secundario">
                        Técnico de segurança do trabalho · prazo {a.prazo} · <span className="text-texto">{ROTULO_STATUS_ACAO[a.status]}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="flex items-center gap-2 text-[0.8125rem] text-texto-secundario">
                Encerra quando nenhuma ação estiver pendente <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
              </p>
            </div>
          </section>
        </div>
      </div>
      <figcaption className="mt-3 text-[0.8125rem] text-texto-secundario">
        Montado com os componentes do próprio portal, com eventos de demonstração. No portal, o evento guarda posição, zona e estados dos EPIs, sem nome nem imagem.
      </figcaption>
    </figure>
  );
}
