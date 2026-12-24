import { PoligonoXZ, type CodigoEpi, type Severidade } from '@sst/contracts';
import { exigir } from '../src/ambiente.ts';
import { criarBanco, type Banco } from '../src/banco.ts';
import { hashSenha, hashToken } from '../src/cripto.ts';
import { exigirConfiguracaoDeProducao } from '../src/producao.ts';
import { Prisma } from '../src/gerado/prisma/client.ts';
import type { Role } from '../src/gerado/prisma/enums.ts';

const PISO = { widthM: 6, lengthM: 8 };
const r = (x1: number, z1: number, x2: number, z2: number) => [
  { x: x1, z: z1 }, { x: x2, z: z1 }, { x: x2, z: z2 }, { x: x1, z: z2 },
];
/** Câmera no lado de z = 8 m, olhando para a origem: coerente com os pixels de calibração (a borda próxima fica larga e embaixo). */
const POSE_CAMERA = { position: { x: 3, y: 3.2, z: 10.4 }, target: { x: 3, z: 3.6 }, fovDeg: 58 };

type ZonaSeed = { id: string; name: string; severity: Severidade; restricted: boolean; polygonXZ: { x: number; z: number }[]; epis: CodigoEpi[] };
const ZONAS: ZonaSeed[] = [
  { id: 'Z01', name: 'Circulação', severity: 'LOW', restricted: false, polygonXZ: r(0.25, 0.25, 5.75, 2.25), epis: ['VEST'] },
  { id: 'Z02', name: 'Bancada de montagem', severity: 'MEDIUM', restricted: false, polygonXZ: r(0.25, 3, 2.75, 7.5), epis: ['HELMET', 'VEST'] },
  {
    id: 'Z03', name: 'Entorno da máquina', severity: 'HIGH', restricted: true, epis: ['HELMET', 'VEST'],
    polygonXZ: [{ x: 3.5, z: 3.5 }, { x: 5.75, z: 3 }, { x: 5.75, z: 7 }, { x: 4.25, z: 7.5 }, { x: 3.25, z: 5.5 }],
  },
];

const NOME_ANTIGO_TECNICO = 'Técnico SST (demo)';

/** Idempotente: só cria o que falta. Não desfaz zonas editadas nem senhas trocadas depois. */
export async function semear(banco: Banco) {
  const site = await banco.site.upsert({
    where: { name: 'Laboratório de demonstração' },
    update: {},
    create: { name: 'Laboratório de demonstração', description: 'Ambiente fictício para demonstração do TCC' },
  });
  const area = await banco.area.upsert({
    where: { siteId_name: { siteId: site.id, name: 'Piso calibrado' } },
    update: {},
    create: { siteId: site.id, name: 'Piso calibrado', ...PISO },
  });

  const epis = { HELMET: { label: 'Capacete', className: 'helmet' }, VEST: { label: 'Colete', className: 'vest' } };
  for (const [code, dados] of Object.entries(epis)) {
    await banco.epiType.upsert({ where: { code }, update: {}, create: { code, ...dados } });
  }
  const idEpi = new Map((await banco.epiType.findMany()).map((e) => [e.code, e.id]));

  const usuarios: [Role, string, string][] = [
    ['ADMIN', 'Administração (demo)', 'ADMIN'],
    ['TECNICO_SST', 'Técnico de segurança do trabalho (demo)', 'TECNICO'],
    ['OPERADOR', 'Operador (demo)', 'OPERADOR'],
  ];
  for (const [role, name, chave] of usuarios) {
    const email = exigir(`SEED_${chave}_EMAIL`);
    const existente = await banco.user.findUnique({ where: { email } });
    if (existente) {
      // Bancos semeados antes de 24/12 têm o nome antigo, com a sigla SST sem explicação. Só esse nome é trocado.
      if (existente.name === NOME_ANTIGO_TECNICO) await banco.user.update({ where: { email }, data: { name } });
      continue;
    }
    await banco.user.create({ data: { email, name, role, passwordHash: await hashSenha(exigir(`SEED_${chave}_PASSWORD`)) } });
  }

  const deviceId = exigir('SEED_DEVICE_ID');
  await banco.device.upsert({
    where: { id: deviceId },
    update: {},
    create: {
      id: deviceId, siteId: site.id, areaId: area.id, name: 'UNO Q (simulada)', simulated: true,
      tokenHash: hashToken(exigir('SEED_DEVICE_TOKEN')), modelVersion: 'ei-model-1127250-2',
      calibrations: {
        create: {
          version: 1, imageWidth: 640, imageHeight: 480, ...PISO,
          imagePoints: [{ x: 212, y: 168 }, { x: 447, y: 175 }, { x: 610, y: 452 }, { x: 38, y: 440 }],
          cameraPose: POSE_CAMERA,
        },
      },
    },
  });

  // Bancos criados antes da Fase 5 não tinham a pose: só desenha o frustum, não muda a homografia.
  await banco.calibration.updateMany({ where: { deviceId, version: 1, cameraPose: { equals: Prisma.DbNull } }, data: { cameraPose: POSE_CAMERA } });

  for (const { id, epis: exigidos, polygonXZ, ...dados } of ZONAS) {
    if (await banco.zone.findUnique({ where: { id } })) continue;
    const poligono = PoligonoXZ.parse(polygonXZ);
    await banco.zone.create({
      data: {
        id, siteId: site.id, areaId: area.id, ...dados, polygonXZ: poligono, version: 1,
        versions: {
          create: {
            version: 1, ...dados, polygonXZ: poligono,
            rules: { create: exigidos.map((code) => ({ epiTypeId: idEpi.get(code)! })) },
          },
        },
      },
    });
  }
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  exigirConfiguracaoDeProducao('O seed');
  const banco = criarBanco(exigir('DATABASE_URL'));
  try {
    await semear(banco);
    console.log(`Seed carregado: ${await banco.zone.count()} zonas, ${await banco.user.count()} usuários, ${await banco.device.count()} dispositivo(s).`);
  } finally {
    await banco.$disconnect();
  }
}
