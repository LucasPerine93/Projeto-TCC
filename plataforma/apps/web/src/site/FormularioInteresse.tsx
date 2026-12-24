import { CAMPO_ARMADILHA, LIMITES_INTERESSE, PedidoInteresse } from '@sst/contracts';
import { cn } from 'cn';
import { CircleCheck, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { api, ErroApi } from '@/api/cliente.ts';
import { EMAIL_PROJETO, emailPreenchido } from './contato.ts';

type Campo = 'nome' | 'email' | 'empresa' | 'mensagem' | 'autorizacao';
type Valores = { nome: string; email: string; empresa: string; mensagem: string; autorizacao: boolean };
type Erros = Partial<Record<Campo, string>>;
type Envio = { estado: 'parado' } | { estado: 'enviando' } | { estado: 'enviado' } | { estado: 'falhou'; mensagem: string };

const VAZIO: Valores = { nome: '', email: '', empresa: '', mensagem: '', autorizacao: false };
const ORDEM: Campo[] = ['nome', 'email', 'empresa', 'mensagem', 'autorizacao'];
const MAX = LIMITES_INTERESSE.mensagem;

const ERRO_ENVIO = {
  limite: 'Muitos envios a partir desta rede. Tente de novo mais tarde. Seu texto continua aqui.',
  rede: 'Não foi possível enviar agora. Seu texto continua aqui; tente de novo em instantes.',
  recusa: 'Alguns campos não passaram na conferência. Revise os campos marcados.',
};

function mensagemDoCampo(campo: Campo, v: Valores): string {
  if (campo === 'nome') return 'Informe seu nome.';
  if (campo === 'email') return 'Informe um e-mail válido, como nome@exemplo.com.';
  if (campo === 'empresa') return `Use até ${LIMITES_INTERESSE.empresa} caracteres.`;
  if (campo === 'mensagem') return v.mensagem.trim().length > MAX ? 'A mensagem passou de 2.000 caracteres.' : 'Escreva uma mensagem.';
  return 'Marque a autorização para enviar.';
}

/** Mesmas regras da API (contrato compartilhado), com as mensagens do site. */
function conferir(v: Valores): Erros {
  const r = PedidoInteresse.safeParse(v);
  if (r.success) return {};
  const erros: Erros = {};
  for (const i of r.error.issues) {
    const campo = i.path[0] as Campo;
    if (ORDEM.includes(campo) && !erros[campo]) erros[campo] = mensagemDoCampo(campo, v);
  }
  return erros;
}

export function FormularioInteresse() {
  const [valores, setValores] = useState<Valores>(VAZIO);
  const [erros, setErros] = useState<Erros>({});
  const [tentou, setTentou] = useState(false);
  const [envio, setEnvio] = useState<Envio>({ estado: 'parado' });
  const armadilha = useRef<HTMLInputElement>(null);
  const sucesso = useRef<HTMLDivElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const id = useId();

  // Leva o foco para a confirmação depois que ela existe no DOM (o leitor de tela anuncia e o teclado continua dali).
  useEffect(() => {
    if (envio.estado === 'enviado') sucesso.current?.focus();
  }, [envio.estado]);

  const mudar = <K extends keyof Valores>(campo: K, valor: Valores[K]) => {
    const novos = { ...valores, [campo]: valor };
    setValores(novos);
    // Depois da primeira tentativa, o erro some assim que o campo fica certo.
    if (tentou) setErros(conferir(novos));
    if (envio.estado === 'falhou') setEnvio({ estado: 'parado' });
  };

  const focarPrimeiro = (e: Erros) => {
    const primeiro = ORDEM.find((c) => e[c]);
    if (primeiro) formulario.current?.querySelector<HTMLElement>(`[name="${primeiro}"]`)?.focus();
  };

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (envio.estado === 'enviando') return;
    setTentou(true);
    const encontrados = conferir(valores);
    setErros(encontrados);
    if (Object.keys(encontrados).length) return focarPrimeiro(encontrados);

    setEnvio({ estado: 'enviando' });
    try {
      await api('/interesse', {
        method: 'POST',
        json: { ...valores, empresa: valores.empresa || undefined, [CAMPO_ARMADILHA]: armadilha.current?.value || undefined },
      });
      setValores(VAZIO);
      setTentou(false);
      setEnvio({ estado: 'enviado' });
    } catch (e) {
      if (e instanceof ErroApi && e.codigo === 'RATE_LIMITED') return setEnvio({ estado: 'falhou', mensagem: ERRO_ENVIO.limite });
      if (e instanceof ErroApi && e.codigo === 'SCHEMA_INVALID' && Array.isArray(e.detalhe)) {
        const doServidor: Erros = {};
        for (const d of e.detalhe as { path?: string }[]) {
          const campo = d.path?.split('.')[0] as Campo;
          if (ORDEM.includes(campo)) doServidor[campo] = mensagemDoCampo(campo, valores);
        }
        setErros(doServidor);
        setEnvio({ estado: 'falhou', mensagem: ERRO_ENVIO.recusa });
        return focarPrimeiro(doServidor);
      }
      setEnvio({ estado: 'falhou', mensagem: ERRO_ENVIO.rede });
    }
  }

  if (envio.estado === 'enviado') {
    return (
      <div ref={sucesso} tabIndex={-1} role="status" className="rounded-md border border-linha bg-superficie p-6 outline-none focus-visible:outline-2 lg:p-8">
        <p className="flex items-start gap-3 text-lg leading-snug text-texto">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-conforme" strokeWidth={1.75} />
          <span>Recebido. Obrigado pelo interesse: a dupla vai ler sua mensagem e responder pelo e-mail informado.</span>
        </p>
        <button
          type="button"
          onClick={() => setEnvio({ estado: 'parado' })}
          className="mt-6 inline-flex min-h-11 items-center text-[0.9375rem] text-texto underline decoration-borda-controle underline-offset-4 hover:decoration-texto"
        >
          Enviar outra mensagem
        </button>
      </div>
    );
  }

  const enviando = envio.estado === 'enviando';
  const restante = MAX - valores.mensagem.length;
  return (
    <form ref={formulario} noValidate onSubmit={enviar} aria-busy={enviando} className="grid gap-6">
      <Campo id={`${id}-nome`} rotulo="Nome" erro={erros.nome}>
        {(props) => (
          <input {...props} name="nome" type="text" autoComplete="name" maxLength={LIMITES_INTERESSE.nome} value={valores.nome} onChange={(e) => mudar('nome', e.target.value)} className={CONTROLE} />
        )}
      </Campo>
      <Campo id={`${id}-email`} rotulo="E-mail" dica="Só para responder você." erro={erros.email}>
        {(props) => (
          <input {...props} name="email" type="email" inputMode="email" autoComplete="email" spellCheck={false} maxLength={LIMITES_INTERESSE.email} value={valores.email} onChange={(e) => mudar('email', e.target.value)} className={CONTROLE} />
        )}
      </Campo>
      <Campo id={`${id}-empresa`} rotulo={<>Empresa ou instituição <span className="font-normal text-texto-secundario">(opcional)</span></>} erro={erros.empresa}>
        {(props) => (
          <input {...props} name="empresa" type="text" autoComplete="organization" maxLength={LIMITES_INTERESSE.empresa} value={valores.empresa} onChange={(e) => mudar('empresa', e.target.value)} className={CONTROLE} />
        )}
      </Campo>
      <Campo
        id={`${id}-mensagem`}
        rotulo="Mensagem"
        dica={
          <span className="flex justify-between gap-4">
            <span>Até 2.000 caracteres.</span>
            <span className={cn('dado tabular-nums', restante < 0 && 'text-risco-texto')}>
              {restante < 0 ? `${(-restante).toLocaleString('pt-BR')} a mais` : `${valores.mensagem.length.toLocaleString('pt-BR')} de 2.000`}
            </span>
          </span>
        }
        erro={erros.mensagem}
      >
        {(props) => (
          <textarea {...props} name="mensagem" rows={6} value={valores.mensagem} onChange={(e) => mudar('mensagem', e.target.value)} className={cn(CONTROLE, 'min-h-40 resize-y py-3 leading-relaxed')} />
        )}
      </Campo>

      {/* Campo-armadilha: fora da tela e fora da ordem de tabulação. Pessoas não o veem; robôs costumam preencher. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={`${id}-extra`}>Não preencha este campo</label>
        {/* Atributos para navegador e gerenciadores de senha (1Password, LastPass, Bitwarden, Dashlane) não preencherem. */}
        <input
          ref={armadilha}
          id={`${id}-extra`}
          name={CAMPO_ARMADILHA}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          data-1p-ignore=""
          data-lpignore="true"
          data-bwignore=""
          data-form-type="other"
          defaultValue=""
        />
      </div>

      <div className="rounded-md border border-linha bg-superficie p-5 text-[0.875rem] leading-relaxed text-texto-secundario">
        <h3 className="mb-2 font-semibold text-texto">Como usamos seus dados.</h3>
        <p>
          Nome, e-mail, empresa e mensagem servem só para responder ao seu contato sobre este projeto. No painel, só os dois autores, Lucas e Victor,
          veem o que você envia. Os dados ficam no banco do servidor que hospeda este site. Os dados não são vendidos, compartilhados nem usados para
          propaganda. Ficam guardados por até 12 meses e depois são apagados. Para pedir que apaguemos antes, escreva para{' '}
          {emailPreenchido() ? (
            <a href={`mailto:${EMAIL_PROJETO}`} className="text-texto underline decoration-borda-controle underline-offset-4 hover:decoration-texto">{EMAIL_PROJETO}</a>
          ) : (
            <span className="text-texto">{EMAIL_PROJETO}</span>
          )}
          . Seu endereço IP é usado por até 1 hora para limitar envios repetidos e não fica guardado com o seu contato.
        </p>
      </div>

      <div className="grid gap-2">
        <label htmlFor={`${id}-autorizacao`} className="flex cursor-pointer items-start gap-3 text-[0.9375rem] leading-relaxed text-texto">
          <input
            id={`${id}-autorizacao`}
            name="autorizacao"
            type="checkbox"
            checked={valores.autorizacao}
            onChange={(e) => mudar('autorizacao', e.target.checked)}
            aria-invalid={!!erros.autorizacao || undefined}
            aria-describedby={erros.autorizacao ? `${id}-autorizacao-erro` : undefined}
            className="mt-1 size-5 shrink-0 cursor-pointer rounded-sm"
          />
          Autorizo o uso destes dados para que a dupla responda ao meu contato, como descrito no aviso acima.
        </label>
        {erros.autorizacao && <ErroCampo id={`${id}-autorizacao-erro`}>{erros.autorizacao}</ErroCampo>}
      </div>

      <div className="grid gap-4">
        {envio.estado === 'falhou' && (
          <p role="alert" className="rounded-md border border-risco/60 bg-risco/10 px-4 py-3 text-[0.9375rem] leading-relaxed text-texto">
            {envio.mensagem}
          </p>
        )}
        <div>
          <button
            type="submit"
            disabled={enviando}
            className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-texto px-6 text-[0.9375rem] font-semibold text-grafite transition-colors hover:bg-texto/90 disabled:cursor-wait disabled:opacity-80"
          >
            {enviando && <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />}
            {enviando ? 'Enviando…' : 'Enviar'}
          </button>
          <span role="status" className="sr-only">{enviando ? 'Enviando…' : ''}</span>
        </div>
      </div>
    </form>
  );
}

const CONTROLE =
  'w-full min-h-11 rounded-sm border border-borda-controle bg-grafite px-3 text-base text-texto transition-colors hover:border-texto-secundario aria-invalid:border-risco-texto';

type PropsControle = { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string };

function Campo({ id, rotulo, dica, erro, children }: { id: string; rotulo: ReactNode; dica?: ReactNode; erro?: string; children: (p: PropsControle) => ReactNode }) {
  const descritores = [dica && `${id}-dica`, erro && `${id}-erro`].filter(Boolean).join(' ');
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-[0.9375rem] font-medium text-texto">{rotulo}</label>
      {children({ id, ...(erro ? { 'aria-invalid': true } : {}), ...(descritores ? { 'aria-describedby': descritores } : {}) })}
      {dica && <div id={`${id}-dica`} className="text-[0.8125rem] text-texto-secundario">{dica}</div>}
      {erro && <ErroCampo id={`${id}-erro`}>{erro}</ErroCampo>}
    </div>
  );
}

function ErroCampo({ id, children }: { id: string; children: ReactNode }) {
  return <p id={id} className="text-[0.875rem] text-risco-texto">{children}</p>;
}
