import { EMAIL_PROJETO, emailPreenchido } from './contato.ts';

/** O e-mail do projeto, com link só quando já existir de verdade. */
export const EmailDoProjeto = () =>
  emailPreenchido()
    ? <a href={`mailto:${EMAIL_PROJETO}`} className="font-semibold text-texto underline">{EMAIL_PROJETO}</a>
    : <strong className="font-semibold text-texto">{EMAIL_PROJETO}</strong>;
