import { Cabo } from './Cabo.tsx';
import { TCC_PRONTO } from './contato.ts';
import { DoRegistroAoCaso } from './DoRegistroAoCaso.tsx';
import { EmailDoProjeto } from './EmailDoProjeto.tsx';
import { Folhas } from './Folhas.tsx';
import { FormularioContato } from './FormularioContato.tsx';
import { Pagina } from './Estrutura.tsx';
import { AbrirTcc } from './saidas.tsx';

export function ComoFunciona() {
  return (
    <Pagina titulo="Como funciona" aberta>
      <div className="mt-8 grid gap-24 lg:mt-10 lg:gap-32">
        <Folhas />
        <Cabo />
        <DoRegistroAoCaso />
      </div>
      <p className="mt-20 border-t border-texto pt-5 text-lg">As cenas são ilustrações com dados simulados.{TCC_PRONTO && <> Para o detalhe de tudo, <AbrirTcc className="underline">leia o TCC em PDF</AbrirTcc>.</>}</p>
    </Pagina>
  );
}

const GUARDA = [
  ['Rosto e identidade', 'Não há reconhecimento facial. Nenhum registro é ligado a nome ou cadastro.'],
  ['Foto', 'A cada infração, a placa grava uma foto da cena no pendrive. Ela mostra quem estava lá e não vai para servidor.'],
  ['Vídeo', 'É analisado na hora e não fica gravado.'],
  ['Posição', 'No portal, os trajetos são apagados em 24 horas. Esse prazo ainda é provisório.'],
  ['Para que serve', 'Só para segurança do trabalho. Não é para medir produtividade nem punir sozinho: uma pessoa revisa cada caso.'],
];
const NAO_FAZ = [
  ['Não substitui ninguém', 'É uma ferramenta de apoio. A empresa continua obrigada a entregar o EPI, exigir o uso e fiscalizar.'],
  ['Não para máquinas', 'Não é um dispositivo de segurança certificado.'],
  ['Só vê capacete e colete', 'Óculos, luvas e cinto ficam de fora.'],
  ['Pode errar', 'Sombra, ângulo ruim ou alguém na frente atrapalham a câmera.'],
];
const Lista = ({ itens }: { itens: string[][] }) => <dl className="mt-4 border-t">{itens.map(([t, x]) => <div key={t} className="border-b py-3.5"><dt className="font-semibold">{t}</dt><dd className="text-texto-secundario">{x}</dd></div>)}</dl>;

export function Privacidade() {
  return (
    <Pagina titulo="Privacidade e limites">
      <div className="mt-8 grid gap-x-16 gap-y-10 md:grid-cols-2">
        <section><h2 className="titulo text-[1.6875rem]">O que é guardado</h2><Lista itens={GUARDA} /><p className="mt-4 text-[0.9375rem] text-texto-secundario">Sem nome não quer dizer anônimo. Com a foto, o horário e o local, alguém pode reconhecer a pessoa. Quem instalar o sistema precisa cuidar da base legal.</p></section>
        <section><h2 className="titulo text-[1.6875rem]">O que ele não faz</h2><Lista itens={NAO_FAZ} /><h2 className="titulo mt-9 text-[1.6875rem]">O que ainda não medimos</h2><p className="mt-3 text-texto-secundario">Precisão da detecção, erro da posição em metros, desempenho da placa, funcionamento sem rede na placa real e tempo de resposta da sinalização. Os resultados entram aqui quando os ensaios forem feitos.</p></section>
      </div>
    </Pagina>
  );
}

export function PaginaContato() {
  return (
    <Pagina titulo="Fale com a gente">
      <div className="mt-4 grid items-start gap-x-16 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="max-w-[44ch] text-texto-secundario"><p>Quer ver o Confere funcionando, tirar uma dúvida ou dar uma opinião? Escreva. Quem responde somos nós, Lucas e Victor.</p><p className="mt-4">Se preferir, mande um e-mail para <EmailDoProjeto />.</p></div>
        <FormularioContato />
      </div>
    </Pagina>
  );
}
