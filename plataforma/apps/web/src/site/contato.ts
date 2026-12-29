// E-mail do projeto, citado no aviso de privacidade do formulário de interesse para pedidos de exclusão.
// Enquanto tiver "[PREENCHER", o build de produção falha (plugin em vite.config.ts). Em desenvolvimento,
// o texto aparece como está.
export const EMAIL_PROJETO = '[PREENCHER: e-mail do projeto]';

export const emailPreenchido = (email = EMAIL_PROJETO) => !email.includes('[PREENCHER');

/**
 * O TCC aparece no site? Ligue (true) só quando o TCC_OFICIAL.pdf, na raiz do repositório, for a versão final,
 * sem nenhuma "PENDÊNCIA DA DUPLA".
 * Desligado: não há link no rodapé nem em Como funciona, e o PDF não vai para o build.
 * Ligado: os links voltam, e o build copia o PDF para /tcc.pdf. Se ele ainda tiver pendência, o build de produção
 * falha e diz as páginas (vite.config.ts).
 */
export const TCC_PRONTO: boolean = false;
