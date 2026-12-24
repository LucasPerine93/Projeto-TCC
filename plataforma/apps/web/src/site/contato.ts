// E-mail do projeto, citado no aviso de privacidade do formulário de interesse para pedidos de exclusão.
// Enquanto tiver "[PREENCHER", o build de produção falha (plugin em vite.config.ts). Em desenvolvimento,
// o texto aparece como está.
export const EMAIL_PROJETO = '[PREENCHER: e-mail do projeto]';

export const emailPreenchido = (email = EMAIL_PROJETO) => !email.includes('[PREENCHER');
