# 🛡️ Painel de Monitoramento e Detecção de EPIs

Sistema autônomo embarcado de monitoramento em tempo real, auditoria e gestão de Equipamentos de Proteção Individual (**EPIs**) — com detecção simultânea de **Capacete** e **Colete Refletivo** —, fiscalização dinâmica de **Área de Risco**, **HUD vetorial em CSS ao vivo**, **visualização espacial 3D ao vivo** por homografia (Three.js offline), **telemetria de hardware em tempo real**, **exportação offline de relatórios em CSV e PDF** e **controle autenticado de pausa/retomada da câmera e da inferência**. Desenvolvido para a placa **Arduino UNO Q** através do ecossistema **Arduino App Lab**, combinando inferência neural local em C++ via **YOLOv11n sobre Tencent NCNN** (SIMD ARM NEON / OpenMP), backend modular orientado a objetos em **Python** com **Injeção de Dependências** (`main.py` como *Composition Root*, FastAPI / Socket.IO via `WebUI`) e uma interface web moderna do tipo Single Page Application (**SPA**) em Vanilla JavaScript e CSS modulares.

---

## 📋 Sumário

- [Visão Geral](#-visão-geral)
- [Principais Funcionalidades](#-principais-funcionalidades)
- [Hardware e Plataforma Embarcada](#-hardware-e-plataforma-embarcada)
- [Estrutura Completa de Diretórios](#-estrutura-completa-de-diretórios)
- [Engenharia e Arquitetura do Pipeline](#-engenharia-e-arquitetura-do-pipeline)
  - [1. Fluxo de Processamento de Dados](#1-fluxo-de-processamento-de-dados)
  - [2. Orquestrador Central e Injeção de Dependências (`main.py`)](#2-orquestrador-central-e-injeção-de-dependências-mainpy)
  - [3. Controle de Câmera e Pausa (`visao/camera.py`)](#3-controle-de-câmera-e-pausa-visaocamerapy)
  - [4. Motor de Inferência YOLOv11n em NCNN (`visao/modelo_yolo.py`)](#4-motor-de-inferência-yolov11n-em-ncnn-visaomodelo_yolopy)
  - [5. Pipeline Concorrente, Associação Anatômica e Tracking (`visao/detector.py`)](#5-pipeline-concorrente-associação-anatômica-e-tracking-visaodetectorpy)
  - [6. Homografia e Projeção 3D (`visao/homografia.py`)](#6-homografia-e-projeção-3d-visaohomografiapy)
  - [7. Autenticação e Segurança Criptográfica (`web/seguranca.py` & `config.py`)](#7-autenticação-e-segurança-criptográfica-websegurancapy--configpy)
  - [8. Servidor de Aplicação e Barramento em Tempo Real (`web/servidor.py`)](#8-servidor-de-aplicação-e-barramento-em-tempo-real-webservidorpy)
  - [9. Persistência e Agregação de Ocorrências (`sistema/banco.py`)](#9-persistência-e-agregação-de-ocorrências-sistemabancopy)
  - [10. Telemetria de Hardware e Monitoramento USB (`sistema/telemetria.py` & `sistema/pendrive.py`)](#10-telemetria-de-hardware-e-monitoramento-usb-sistematelemetriapy--sistemapendrivepy)
- [Modelagem de Dados (SQLite e JSON)](#-modelagem-de-dados-sqlite-e-json)
  - [Tabela SQLite (`ocorrencias`)](#tabela-sqlite-ocorrencias)
  - [Dicionário de Dados](#dicionário-de-dados)
  - [Arquivo de Calibração 3D (`dados.json`)](#arquivo-de-calibração-3d-dadosjson)
- [Interface do Usuário (Frontend SPA)](#-interface-do-usuário-frontend-spa)
  - [Fluxo de Telas e Navegação](#fluxo-de-telas-e-navegação)
  - [Componentes e Recursos Visuais](#componentes-e-recursos-visuais)
  - [Sprite de Ícones Vetoriais SVG](#sprite-de-ícones-vetoriais-svg)
- [Protocolos de Comunicação e APIs](#-protocolos-de-comunicação-e-apis)
  - [Rotas HTTP REST (FastAPI)](#rotas-http-rest-fastapi)
  - [Mensageria WebSocket (`WebUI`)](#mensageria-websocket-webui)
  - [Padronização dos Logs do Sistema](#padronização-dos-logs-do-sistema)
- [Guia de Configuração e Execução](#-guia-de-configuração-e-execução)
  - [Pré-requisitos](#pré-requisitos)
  - [Configuração de Credenciais e Parâmetros](#configuração-de-credenciais-e-parâmetros)
  - [Executando no Arduino App Lab](#executando-no-arduino-app-lab)
  - [Calibrando o Espaço 3D](#calibrando-o-espaço-3d)
  - [Ajustes e Calibração de Parâmetros](#ajustes-e-calibração-de-parâmetros)
- [Autoria e Créditos](#-autoria-e-créditos)

---

## 🎯 Visão Geral

O projeto tem como missão elevar a conformidade com as normas regulamentadoras de segurança do trabalho (notadamente a **NR-6**) em canteiros de obras e plantas industriais. Através da automação inteligente por visão computacional, o sistema atua como uma barreira preventiva contra acidentes graves, mitigando falhas humanas na fiscalização.

O sistema opera **100% no dispositivo (Edge Computing) e totalmente offline**, executando a inferência neural acelerada em C++ (NCNN), a validação geométrica de conformidade, a projeção espacial 3D por homografia, a gestão de banco de dados e a disponibilização da interface web (com todas as bibliotecas JavaScript embarcadas localmente) na placa Arduino UNO Q, sem depender de conexão com nuvem ou serviços externos.

---

## ✨ Principais Funcionalidades

- **Inferência Neural Local em C++ (`YOLOv11n` + `Tencent NCNN`)**: Executa um modelo YOLOv11n enxuto (~2M parâmetros / `4,6 MB`) treinado no Edge Impulse e convertido via ONNX/PNNX para o motor C++ **NCNN**, aproveitando instruções vetoriais **ARM NEON** em 3 núcleos dedicados do SoC Qualcomm QRB2210 (`num_threads=3`, `lightmode=True`, `openmp_blocktime=0`), com pré-processamento *Letterbox* (`320×320`) e pós-processamento vetorial + **NMS multi-classe em NumPy puro** (eliminando dependência do módulo `cv2.dnn` e do antigo brick fechado de visão).
- **Pipeline Concorrente Assíncrono (*Latest-Frame* em 2 Threads)**: Desacopla a captura/transmissão de vídeo (`iniciar_camera` a **15 FPS**, JPEG `quality=55` em Base64 via WebSocket) da inferência neural (`iniciar_deteccao`), compartilhando o quadro mais recente (`_frame_atual`) de forma *zero-copy* sob `threading.Lock`. Garante vídeo fluido sem engasgos, zero acúmulo de atraso no buffer V4L2 e descarte automático de quadros repetidos.
- **HUD de Detecção ao Vivo em CSS (`#overlay-camera`)**: Sobreposto em `%` diretamente acima da tag `<img id="video">`, renderiza em tempo real as caixas dos operários com etiqueta `#ID`, caixas tracejadas de capacete e colete validados anatomicamente e código de cores semântico sincronizado com o modelo 3D (**Seguro** em verde, **Alerta** em amarelo para ausência parcial de EPI e **Perigo** em vermelho pulsante para incursão em área de risco ou ausência simultânea de capacete e colete).
- **Arquitetura Limpa com Orquestrador Central (*Composition Root*)**: Todo o backend é estruturado em classes de domínio desacopladas com **Injeção de Dependências** centralizada em `python/main.py` — zero imports circulares, zero variáveis `global`, zero `import config` fora da `main.py` e zero efeitos colaterais em tempo de importação.
- **Validação Anatômica Espacial**: Algoritmo geométrico com faixas configuráveis em `python/config.py` que restringe a validação do capacete à região da cabeça/testa e do colete à região do tronco/peito, associando o EPI ao operário mais próximo via distância euclidiana.
- **Demarcação Dinâmica de Área de Risco**: Ferramenta interativa no frontend onde o operador clica e arrasta sobre a transmissão de vídeo para delimitar uma zona perigosa retangular em vermelho translúcido em tempo real.
- **Controle Autenticado de Pausa e Resiliência de Hardware**: Botão dedicado na tela de vídeo que permite pausar e retomar o hardware da câmera (`CameraPausavel`, com `threading.Lock`), limpar o HUD ao vivo e suspender a inferência mediante confirmação de senha `scrypt`. Configura `camera.first_connection_max_retries = 2` com política *Fail-Fast* (`CameraError` + `sys.exit(1)`) na inicialização e *backoff* protegido de `1 s` contra desconexão USB durante a operação. Exibe banner fixo pulsante (`MONITORAMENTO PAUSADO`) e sincroniza o estado entre clientes conectados.
- **Visualização Espacial 3D ao Vivo (Offline)**: Cena interativa em **Three.js** (`OrbitControls`) 100% local que projeta a posição real dos operários em metros no plano $XZ$ a partir da base da caixa delimitadora, utilizando matriz de homografia $3 \times 3$ calculada via **DLT/SVD** (`numpy`). Os operários são renderizados como cilindros com interpolação suave de movimento, remoção automática por inatividade (`1,5 s`) e código de cores por conformidade (**Conforme**, **Parcial** e **Risco**).
- **Calibração 3D por 4 Pontos**: Tela dedicada que lê instantaneamente o último quadro em memória (`GET /foto_calibrar`, sem disputar o barramento USB com o stream), permite marcar 4 pontos de referência no chão e informar as dimensões reais (largura e comprimento em metros), salvando a calibração no pendrive (`/app/pendrive/dados.json`) com confirmação real do servidor (`dados_salvos`) e recarregamento automático na inicialização.
- **Rastreamento Multi-operário (Tracking Temporal)**: Identifica e associa cada operário por ID único entre quadros consecutivos por distância euclidiana de centroides ($< 120$ px), expurgando cadastros inativos após 20 segundos de ausência.
- **Cooldown Inteligente de Persistência e Throttle de Erros**: Aplica intervalo mínimo de 20 segundos entre salvamentos para um mesmo indivíduo rastreado (atualizado exclusivamente quando `Banco.salvar_ocorrencias()` retorna `True`), além de *throttle* independente de 5 segundos em `Banco` para logs de erro de armazenamento/pendrive ausente (evitando inundar o console sem bloquear múltiplos operários no mesmo quadro).
- **Registro Fotográfico e Telemetria de Infrações**: Comprime sob demanda (`JPEG quality=85`) o quadro original limpo (sem caixas pintadas nos pixels) e grava no pendrive acompanhado das coordenadas do centroide (`posicao_x`, `posicao_y`), pontuações de confiança, carimbo de data/hora (ISO 8601) e do contexto completo de todos os operários detectados no frame (`deteccoes_frame` em JSON, incluindo `id` e flag `principal`). Em caso de erro SQLite, executa *rollback* físico removendo a imagem recém-gravada.
- **Classificação em 4 Categorias de Ocorrência (com prioridade)**: Centralizada em `Deteccao._classificar_operario()`, persiste exclusivamente eventos de não conformidade ou incursão em risco, na seguinte ordem de prioridade:
  1. `Operario na area de risco`
  2. `Sem colete`
  3. `Sem capacete`
  4. `Sem capacete e colete`
  *(Operários classificados como `Operario seguro` — com capacete, colete e fora da área de risco — não disparam gravação própria no banco; são exibidos em verde no HUD ao vivo e no modelo 3D, incluídos no contexto `deteccoes_frame` quando coexistem com um infrator no mesmo quadro e geram log `[OK]` com intervalo mínimo de 5 segundos.)*
- **Segurança Criptográfica com `scrypt`**: Classe `Seguranca` encapsulando credenciais via *Name Mangling* (`__hash_salvo`, `__salt_salvo`) injetadas a partir de `python/config.py` (sem senha em texto puro). Validações utilizam `hashlib.scrypt` e comparação em tempo constante (`secrets.compare_digest`), prevenindo ataques de força bruta e *timing attacks*.
- **Isolamento de Respostas de Autenticação e Feedback**: As respostas individuais de login (`liberado`, `rejeitado`), recusa/erro de pausa (`estado_camera_negada`, `estado_camera_erro`) e status de salvamento da calibração 3D (`dados_salvos`) utilizam `room=cliente`, garantindo que apenas a estação solicitante receba o desbloqueio ou a notificação correspondente.
- **Navegação por Barra Lateral Persistente com Telemetria**: Menu lateral fixo (`#barra-lateral`, convertido em barra inferior responsiva em telas $\le 820\text{ px}$) com acesso direto à Câmera ao Vivo, Painel Analítico, Galeria de Infrações, Modelo 3D, **Popover de Telemetria da Placa** (acionado por *hover*) e Bloqueio do Painel.
- **Telemetria de Hardware em Tempo Real (Arduino UNO Q + Pendrive)**: Painel flutuante sob demanda (polling HTTP de `1 s` ativo apenas enquanto o popover está aberto, com trava anti-sobreposição de requisições) exibindo uso percentual da CPU, **temperatura dos clusters de CPU** lida diretamente via `sysfs` (`/sys/class/thermal/thermal_zone*/temp` para `cpuss0-thermal` e `cpuss1-thermal` em `< 2 ms`, contornando o gargalo de ~5 s do `psutil`), memória RAM (usada/total em GiB) e status/capacidade/espaço livre do pendrive USB.
- **Painel Analítico de Conformidade (Dashboard) e Exportação Offline**:
  - 4 cartões de KPIs: Total de Observações, Tipos de Infração, Infração Mais Comum e Última Ocorrência.
  - Gráfico em rosca (**Chart.js v4.4.4**) exibindo a distribuição quantitativa das ocorrências (com taxas percentuais também calculadas e fornecidas pela API).
  - Tabela rolável com cabeçalho fixo (`sticky`) exibindo o histórico detalhado dos eventos recentes ordenados do mais novo para o mais antigo.
  - **Exportação de Relatórios em CSV e PDF (100% Client-Side e Offline)**: Modal dedicado (`#modos-exportacao`) gerando arquivos diretamente no navegador sem onerar a placa (CSV com BOM UTF-8 e separador `;` para Excel `pt-BR`; PDF A4 via **jsPDF** + **AutoTable** com KPIs, captura dinâmica do gráfico Chart.js e tabela paginada).
- **Galeria de Evidências Fotográficas com Overlay Interativo Multi-operário**:
  - Grade responsiva de miniaturas com carregamento sob demanda (`loading="lazy"`), selo de câmera, tipo de ocorrência, `#id` e data/hora formatada.
  - Modal de inspeção ampliada com **overlay HTML interativo em `%`** sobre a foto original preservada no pendrive: cada operário do frame é um botão clicável (`.box-operario` com etiqueta `#1`, `#2`..., cor vermelha para infração ou verde para `Operario seguro` e `z-index` inversamente proporcional à área), acompanhado das caixas tracejadas de capacete e colete (`pointer-events: none`), barras dinâmicas de confiança e exclusão física segura (`os.path.basename`).

---

## 🖥️ Hardware e Plataforma Embarcada

| Componente | Especificação | Descrição |
| :--- | :--- | :--- |
| **Placa** | Arduino UNO Q | Plataforma computacional embarcada equipada com SoC **Qualcomm QRB2210** (Quad-core ARM Cortex-A53 @ 2.0 GHz, ARMv8.0-A NEON, ~1,7 GiB RAM útil). |
| **Ambiente de Execução** | Arduino App Lab | Orquestrador de contêineres Docker e ciclo de vida da aplicação. |
| **Bricks Ativos** | `arduino:web_ui` | Servidor HTTP (FastAPI) e barramento WebSocket (Socket.IO) definido em `app.yaml`. |
| **Motor e Modelo de IA** | **Tencent NCNN** +<br>`ei_epis_detection...model.11.ncnn` | Rede neural **YOLOv11n** (`320×320` RGB, ~2M parâmetros, `4,6 MB`) treinada no Edge Impulse, convertida via ONNX/PNNX e executada em C++ nos núcleos Cortex-A53 (`num_threads=3`, `lightmode=True`, `openmp_blocktime=0`). |
| **Câmera** | Câmera USB (índice `0`) | Resolução configurada em **640×480** pixels a **15 FPS** (`first_connection_max_retries=2`), gerenciada pelo wrapper thread-safe `CameraPausavel`. |
| **Armazenamento Externo** | Pendrive USB (`/app/pendrive`) | Unidade de montagem contendo o banco SQLite (`seguranca.db`), o repositório de fotos limpas (`evidencias/`) e a calibração 3D (`dados.json`). |

---

## 📁 Estrutura Completa de Diretórios

```text
Projeto-TCC/
├── app.yaml                                  # Definição da aplicação e do brick arduino:web_ui no Arduino App Lab
├── README.md                                 # Documentação técnica e arquitetural completa do projeto
├── .gitignore                                # Regras de exclusão do Git (credenciais e arquivos locais não versionados)
├── python/                                   # Backend modular em Python orientado a objetos com Injeção de Dependências
│   ├── main.py                               # Orquestrador central (Composition Root) — instâncias, rotas, threads e App.run()
│   ├── requirements.txt                      # Dependências externas Python (numpy, psutil, ncnn) instaladas no contêiner
│   ├── config.py                             # Hash/salt scrypt, zonas anatômicas e CAMINHO_PENDRIVE (não versionado)
│   ├── config.example.py                     # Template de referência para criação do config.py
│   ├── modelos/                              # Pesos e grafo compilados para o motor C++ Tencent NCNN
│   │   ├── ei_epis_detection_object_detection_tensorflow_lite_float32_model.11.ncnn.param
│   │   └── ei_epis_detection_object_detection_tensorflow_lite_float32_model.11.ncnn.bin
│   ├── visao/                                # Pacote de captura, inferência neural, regras geométricas e projeção 3D
│   │   ├── __init__.py
│   │   ├── camera.py                         # Classe CameraPausavel thread-safe desacoplada (Duck Typing + Lock)
│   │   ├── modelo_yolo.py                    # Classe ModeloYoloNCNN (Letterbox 320×320, inferência NCNN e NMS em NumPy)
│   │   ├── detector.py                       # Classe Deteccao (threads de stream e IA, zonas anatômicas, tracking e 3D)
│   │   └── homografia.py                     # Classe Homografia (cálculo DLT/SVD, projeção pixel→metro e dados.json)
│   ├── web/                                  # Pacote de comunicação web e autenticação criptográfica
│   │   ├── __init__.py
│   │   ├── seguranca.py                      # Classe Seguranca (hashlib.scrypt, Name Mangling e secrets.compare_digest)
│   │   └── servidor.py                       # Classe Servidor (WebUI, inicialização em 2 fases, rotas HTTP e WebSockets)
│   └── sistema/                              # Pacote de persistência SQLite, armazenamento externo e telemetria
│       ├── __init__.py
│       ├── banco.py                          # Classe Banco (SQLite, gravação transacional de JPEGs, KPIs e throttle de erros)
│       ├── pendrive.py                       # Utilitário puro de verificação de montagem USB (os.path.ismount)
│       └── telemetria.py                     # Classe Telemetria (CPU, temperatura via sysfs, RAM e espaço do pendrive)
└── assets/                                   # Frontend da Interface Web (Single Page Application 100% offline)
    ├── index.html                            # Marcação das 6 telas, palco de vídeo em 3 camadas, barra lateral e 4 modais
    ├── icones.svg                            # Sprite com 24 ícones vetoriais SVG reutilizáveis
    ├── css/                                  # Folhas de estilo modulares com CSS Cascade Layers (@layer global, telas)
    │   ├── style.css                         # Orquestrador (@layer/@import), variáveis :root, botões e barra lateral
    │   ├── telemetria_placa.css              # Popover flutuante de telemetria, moldura animada e responsividade
    │   ├── tela_bloqueio.css                 # Layout e animações da tela de autenticação
    │   ├── tela_camera.css                   # Stream <img>, HUD CSS ao vivo (#overlay-camera), canvas de risco e logs
    │   ├── tela_dashboard.css                # Cards de KPI, gráfico, tabela sticky, modal de exportação e toast
    │   ├── tela_galeria.css                  # Grade de evidências, modal ampliado, barras de confiança e exclusão
    │   ├── tela_3d.css                       # Janela do ambiente 3D interativo e legenda de conformidade
    │   └── calibrar_3d.css                   # Palco de marcação dos 4 pontos e formulário de dimensões reais
    ├── js/                                   # Módulos ES6 organizados por responsabilidade e tela
    │   ├── app.js                            # Roteador central entre telas e sincronização inicial (DOMContentLoaded)
    │   ├── core/
    │   │   └── conexao_ui.js                 # Instância compartilhada do cliente WebUI (Socket.IO)
    │   ├── componentes/
    │   │   └── telemetria_placa.js           # Polling sob demanda (1 s via hover) e renderização da telemetria
    │   ├── telas/
    │   │   ├── tela_bloqueio.js              # Login, submissão de senha e feedback de erro
    │   │   ├── galeria/
    │   │   │   ├── tela_galeria.js           # Grade de fotos, modal de inspeção, barras de confiança e exclusão
    │   │   │   └── overlay_deteccoes.js      # Overlay interativo em % sobre evidências salvas no pendrive
    │   │   ├── camera/
    │   │   │   ├── tela_camera.js            # Recepção de frames WS, renderização do HUD CSS ao vivo, logs e pausa
    │   │   │   └── tela_canvas.js            # Desenho interativo e sincronização do retângulo de área de risco
    │   │   ├── 3d/
    │   │   │   ├── tela_3d.js                # Cena Three.js offline, OrbitControls e interpolação dos operários
    │   │   │   └── calibrar_3d.js            # Snapshot de referência, marcação dos 4 pontos e envio da calibração
    │   │   └── dashboard/
    │   │       ├── tela_dashboard.js         # Carregamento de KPIs, gráfico Chart.js, tabela e modal de exportação
    │   │       ├── exportar_csv.js           # Geração client-side de CSV (UTF-8 BOM, ';') com KPIs e ocorrências
    │   │       └── exportar_pdf.js           # Geração client-side de PDF (jsPDF + AutoTable + snapshot do gráfico)
    │   └── utils/
    │       ├── formatarCoord.js              # Formatação de coordenadas numéricas (1 casa decimal)
    │       └── formatarDataHora.js           # Conversão de timestamps ISO 8601 para formato brasileiro (pt-BR)
    └── libs/                                 # Dependências de terceiros embarcadas localmente (100% offline)
        ├── arduino.js                        # Camada cliente WebUI do Arduino App Lab
        ├── chart.umd.min.js                  # Chart.js v4.4.4 para gráficos analíticos
        ├── socket.io.min.js                  # Cliente Socket.IO v4.8.1
        ├── pdf/                              # Motor de geração de relatórios PDF no navegador
        │   ├── jspdf.umd.min.js              # Biblioteca base jsPDF (formato A4, textos e imagens)
        │   └── jspdf.plugin.autotable.min.js # Plugin AutoTable para tabelas estilizadas com paginação automática
        └── Three.js/                         # Biblioteca Three.js (revisão 188dev) em ES Modules para cena 3D
            ├── three.module.js               # Módulo principal Three.js (renderizador WebGL e re-exports)
            ├── three.core.js                 # Núcleo matemático, geometrias, materiais e objetos da cena
            └── OrbitControls.js              # Controles orbitais de câmera (rotação, zoom e damping)
```

---

## ⚙️ Engenharia e Arquitetura do Pipeline

### 1. Fluxo de Processamento de Dados

```text
               [ python/main.py — Composition Root (Injeção de Dependências) ]
                                             │
                                             ▼
                      [ Câmera USB (640×480 @ 15 FPS, max_retries=2) ]
                                             │
                                             ▼
                [ visao/camera.py: CameraPausavel (Lock) ] ──(pausada?)──> sleep(0.3s) / None
                                             │
                         capture()           ▼ (Thread 1: Deteccao.iniciar_camera)
            ┌────────────────────────────────┴───────────────────────────────────┐
            ▼                                                                    ▼
  [ Atualiza _frame_atual sob _lock ]                              [ cv2.imencode('.jpg', q=55) + Base64 ]
            │                     │                                              │
            │                     │ GET /foto_calibrar                           │ WS: frame_camera (15 FPS)
            │                     ▼                                              ▼
            │       [ Deteccao.capturar_imagem (q=85) ]               [ <img id="video"> (z-index: 1) ]
            │                     │
            │                     ▼
            │       [ calibrar_3d.js (4 pts + L×C em m) ]
            │                     │ WS: dados_calibracao
            │                     ▼
            │       [ Homografia.salvar_calibracao (SVD) ] ──> [ /app/pendrive/dados.json ]
            │                                                                    │ (_matriz_atual)
            ▼ (Thread 2: Deteccao.iniciar_deteccao — Padrão Latest-Frame)        │
  [ Lê snapshot de _frame_atual sob _lock ]                                      │
  (ignora se None ou igual ao ultimo_frame_processado)                           │
            │                                                                    │
            ▼                                                                    │
  [ visao/modelo_yolo.py: ModeloYoloNCNN.inferir(frame) ]                        │
    ├── Letterbox 640×480 ➔ 320×240 + bordas 40px (RGB float32 [1,320,320,3])    │
    ├── NCNN C++ (3 threads Cortex-A53, lightmode=True, openmp_blocktime=0)      │
    └── Saída out0 (2100, 7) ➔ Reversão Letterbox + NMS NumPy por classe         │
            │                                                                    │
            ▼ specs_frame {"helmet": [...], "person": [...], "vest": [...]}      │
  [ Deteccao._operario_detectado ➔ _organizar_dado ]                             │
    ├── Retorna [] se person == []                                               │
    ├── Validação Anatômica (CABECA: [-15%, +35%] | TRONCO: [+36%, +80%])        │
    └── Área de Risco (Servidor.obter_area_risco)                                │
            │                                                                    │
            ├── 1. [ _analisar_seguranca ] ──> WS: log_deteccao (throttle > 5 s) │
            │                                                                    │
            ├── 2. [ _rastrear_operarios ] (dist < 120 px | expurgo > 20 s)      │
            │        └── Se infração e cooldown (> 20 s):                        │
            │            _filtrar_salvamento (JPEG limpo q=85 + lista_frame)     │
            │                     │                                              │
            │                     ▼                                              │
            │            [ Banco.salvar_ocorrencias -> bool ]                    │
            │              ├── Valida USB (throttle de erro > 5 s)               │
            │              ├── Grava JPEG limpo em /app/pendrive/evidencias/     │
            │              └── INSERT SQLite (rollback físico em erro)           │
            │                                                                    │
            ├── 3. [ _enviar_dados_3d ] ◄────────────────────────────────────────┘
            │        └── Homografia.pixel_para_metro ──> WS: operarios_3d ──> [ tela_3d.js ]
            │
            └── 4. [ _montar_dados_frame ] ──> WS: caixas_inferencia ──> [ <div id="overlay-camera"> ]
```

---

### 2. Orquestrador Central e Injeção de Dependências (`main.py`)

O módulo [`python/main.py`](python/main.py) atua como **Raiz de Composição (*Composition Root*)** do sistema. Nenhum outro módulo do projeto importa `config.py`, mantém variáveis `global` mutáveis, executa efeitos colaterais em tempo de importação ou possui dependências circulares:

- **Inicialização em Duas Fases do `Servidor`**: `Servidor()` é instanciado sem dependências para disponibilizar imediatamente seus canais de saída (`enviar_log`, `enviar_operarios_3d`, `obter_area_risco`, `enviar_frame_camera` e `enviar_caixas`), que são injetados como callbacks nos construtores de `CameraPausavel`, `Banco` e `Deteccao`. Ao final, `servidor.conectar_rotas(...)` recebe os objetos prontos e registra os eventos WebSocket e rotas HTTP.
- **Política *Fail-Fast* na Câmera USB**: Tanto a instanciação `Camera(...)` quanto a abertura do stream `camera_deteccao.start()` são protegidas contra `CameraError`, encerrando o contêiner explicitamente com `sys.exit(1)` em caso de falha crítica de hardware no boot.
- **Disparo Concorrente**: Inicia `deteccao.iniciar_camera` e `deteccao.iniciar_deteccao` em threads *daemon* independentes antes de entregar o ciclo de vida ao `App.run()`.

```python
# Trecho resumido da orquestração em python/main.py
seguranca = Seguranca(salt_salvo=config.SALT_SALVO, hash_salvo=config.HASH_SALVO)
telemetria = Telemetria(caminho_pendrive=config.CAMINHO_PENDRIVE, verificar_pendrive=pendrive.verificar_pendrive)
telemetria.mapear_sensores_cpu()

servidor = Servidor()

try:
    camera = Camera(source=0, resolution=(640, 480), fps=15)
    camera.first_connection_max_retries = 2
    camera_deteccao = CameraPausavel(camera=camera, log=servidor.enviar_log)
except CameraError as erro:
    print("[ERRO]: Não foi possivel acessar a câmera\n[DETALHES]: ", erro)
    sys.exit(1)

homografia = Homografia(caminho_pendrive=config.CAMINHO_PENDRIVE, verificar_pendrive=pendrive.verificar_pendrive)
banco = Banco(caminho_pendrive=config.CAMINHO_PENDRIVE, log=servidor.enviar_log, verificar_pendrive=pendrive.verificar_pendrive)

modelo_yolo = ModeloYoloNCNN(
    caminho_param=caminho_param,
    caminho_bin=caminho_bin,
    confianca=0.4,
    limiar_nms=0.45,
    num_threads=3
)

deteccao = Deteccao(
    regiao_cabeca=config.CABECA,
    regiao_tronco=config.TRONCO,
    regiao_testa_operario=config.TESTA_OPERARIO,
    regiao_peito=config.PEITO,
    camera=camera_deteccao,
    modelo_deteccao=modelo_yolo,
    homografia=homografia,
    banco=banco,
    log=servidor.enviar_log,
    enviar_operarios_3d=servidor.enviar_operarios_3d,
    obter_area_risco=servidor.obter_area_risco,
    enviar_frame=servidor.enviar_frame_camera,
    enviar_caixas=servidor.enviar_caixas
)

homografia.carregar_calibracao()
servidor.conectar_rotas(
    telemetria=telemetria, homografia=homografia, seguranca=seguranca,
    detector=deteccao, camera=camera_deteccao, banco=banco
)

try:
    camera_deteccao.start()
except CameraError as erro:
    print("[ERRO]: Não foi possivel acessar a câmera\n[DETALHES]: ", erro)
    sys.exit(1)

threading.Thread(target=deteccao.iniciar_camera, daemon=True).start()
time.sleep(0.2)
threading.Thread(target=deteccao.iniciar_deteccao, daemon=True).start()

App.run()
```

---

### 3. Controle de Câmera e Pausa (`visao/camera.py`)

O módulo [`python/visao/camera.py`](python/visao/camera.py) define a classe `CameraPausavel` completamente desacoplada de bibliotecas de hardware (*Duck Typing*), recebendo o objeto `camera` e o callback `log: Callable[[str], None]` por injeção:

- **Limitação de Retentativas (`main.py`)**: A instância `Camera(source=0, resolution=(640, 480), fps=15)` recebe `camera.first_connection_max_retries = 2` (atributo herdado de `base_camera` em `arduino.app_peripherals.camera`), eliminando a espera de ~3 minutos das 10 tentativas padrão caso a câmera USB esteja desconectada ao retomar o monitoramento.
- **Sincronização Thread-Safe (`CameraPausavel`)**:
  - Mantém `self.pausada = False`, `self._camera`, `self._log` e `self._lock = threading.Lock()`.
  - **`capture()`**: Quando `pausada` é `True`, aguarda `0.3 s` (`time.sleep(0.3)`) para evitar espera ocupada (*busy-wait*) e retorna `None`. Caso contrário, adquire `_lock`, revalida `pausada` e delega a leitura para `self._camera.capture()`.
  - **`alternar_pausa() -> bool | None`**: Sob `_lock`, executa `self._camera.stop()` (ao pausar) ou `self._camera.start()` (ao retomar), atualizando e retornando `self.pausada`. Em caso de exceção, preserva o estado anterior, emite `[ERRO]: Falha ao alternar o estado da camera` no terminal e via callback `self._log`, e retorna `None`.

---

### 4. Motor de Inferência YOLOv11n em NCNN (`visao/modelo_yolo.py`)

O módulo [`python/visao/modelo_yolo.py`](python/visao/modelo_yolo.py) encapsula na classe `ModeloYoloNCNN` todo o ciclo de pré-processamento, execução neural em C++ e pós-processamento geométrico da rede **YOLOv11n**:

- **Modelo Compilado e Ajustado para o SoC QRB2210**:
  - Utiliza o modelo `ei_epis_detection_object_detection_tensorflow_lite_float32_model.11.ncnn` (`4,6 MB`, ~2M parâmetros, entrada `320×320` RGB `NHWC` com camada inicial `Permute 0=4`).
  - **`num_threads = 3`**: Reserva 3 núcleos ARM Cortex-A53 para o paralelismo OpenMP das convoluções NEON, mantendo **1 núcleo livre** para o stream de vídeo, codificação JPEG e mensageria WebSocket.
  - **`lightmode = True`**: Recicla os *blobs* intermediários das 492 camadas da rede, reduzindo o consumo de RAM e melhorando a localidade no cache L2.
  - **`openmp_blocktime = 0`**: Elimina o *spin-wait* padrão de `20 ms` do OpenMP após cada inferência, devolvendo imediatamente os núcleos ao agendador Linux e reduzindo a temperatura operacional do SoC em ~2 °C sem perda de FPS.
- **Pré-processamento *Letterbox* (`_preprocessar`)**:
  - Redimensiona o quadro `640×480` mantendo a proporção `1:1` ($\text{escala} = \min(320/640,\; 320/480) = 0{,}5 \rightarrow 320\times 240$) e aplica bordas simétricas de `40 px` no topo e na base na cor cinza neutra `(114, 114, 114)` para fechar `320×320` sem distorcer objetos nem cortar as laterais do campo de visão.
  - Converte de `BGR` para `RGB`, normaliza em `float32` (`[0.0, 1.0]`) e formata um bloco contíguo `[1, 320, 320, 3]`.
- **Decodificação de Saída e NMS Multi-Classe em NumPy (`inferir` & `_nms_numpy`)**:
  - Extrai o tensor único `"out0"` de dimensão `(2100, 7)` ($40\times 40 + 20\times 20 + 10\times 10 = 2100$ âncoras), onde as colunas `0..3` já contêm `[x1, y1, x2, y2]` decodificados em `[0.0, 1.0]` e as colunas `4..6` contêm as probabilidades pós-sigmoid das classes `("helmet", "person", "vest")`.
  - Reverte o *Letterbox* ($\text{caixas} = (\text{caixas} \cdot 320 - \text{pad}) / \text{escala}$), limita às bordas reais com `np.clip` e executa `_nms_numpy` (Non-Maximum Suppression 100% vetorizado em NumPy puro, contornando a ausência de `cv2.dnn` no ambiente embarcado) **separadamente para cada classe** (`limiar_nms = 0.45`), impedindo que a caixa maior de `person` suprima caixas internas de `vest` ou `helmet`.
  - Retorna o dicionário padronizado `{"helmet": [...], "person": [...], "vest": [...]}` contendo `"bounding_box_xyxy"` e `"confidence"`.

---

### 5. Pipeline Concorrente, Associação Anatômica e Tracking (`visao/detector.py`)

O módulo [`python/visao/detector.py`](python/visao/detector.py) implementa a classe `Deteccao` e a dataclass `Operario`, coordenando o stream de vídeo, o consumo do modelo NCNN, a validação anatômica, o rastreamento temporal e a projeção 3D:

#### Arquitetura Concorrente *Latest-Frame* (2 Threads)
- **`iniciar_camera()` (Thread de Captura e Vídeo)**: Captura continuamente quadros de `CameraPausavel`, atualiza `self._frame_atual` sob `self._lock`, codifica o quadro limpo em JPEG leve (`quality=55`) + Base64 e emite via callback `enviar_frame` (`frame_camera` a 15 FPS). Conta com bloco `try/except` com limpeza de `_frame_atual` e *backoff* de `1 s` fora do lock para sobreviver a desconexões físicas do cabo USB sem gerar *log storm*.
- **`iniciar_deteccao()` (Thread de Inferência e Regras)**: Obtém uma referência atômica local de `self._frame_atual` sob `self._lock`. Se `frame is None` ou `frame is ultimo_frame_processado`, aguarda `10 ms` sem reprocessar quadros repetidos. Caso contrário, executa `self._modelo_deteccao.inferir(frame)`, processa as regras de negócio em `_operario_detectado` e emite a lista serializada de operários via `enviar_caixas` (`caixas_inferencia`).

#### Modelagem em Memória (`Operario`)
```python
@dataclass
class Operario:
    id: int | None = None
    box_xyxy_operario: tuple | None = None
    box_xyxy_capacete: tuple | None = None
    box_xyxy_colete: tuple | None = None
    tem_colete: bool = False
    tem_capacete: bool = False
    risco_detectado: bool = False
    conf_pessoa: float | None = None
    conf_capacete: float | None = None
    conf_colete: float | None = None
```

#### Regras Geométricas de Associação de EPIs
Para evitar que um capacete no chão ou na mão seja validado, ou que o EPI de um trabalhador seja atribuído a outro próximo, `Deteccao` recebe as frações anatômicas injetadas a partir de `python/config.py` proporcionais à altura do operário ($H = |y_2 - y_1|$):

1. **Capacete (`helmet`)**:
   - **Faixa Vertical (`CABECA`)**: padrão `(-0.15, 0.35)` $\rightarrow \left[y_1 - 0{,}15 \cdot H,\; y_1 + 0{,}35 \cdot H\right]$.
   - **Ponto Alvo (`TESTA_OPERARIO`)**: padrão `0.10` $\rightarrow y_{\text{alvo}} = y_1 + 0{,}10 \cdot H$.
   - **Faixa Horizontal**: $x_1 \le x_{\text{centro\_capacete}} \le x_2$.
2. **Colete Refletivo (`vest`)**:
   - **Faixa Vertical (`TRONCO`)**: padrão `(0.36, 0.80)` $\rightarrow \left[y_1 + 0{,}36 \cdot H,\; y_1 + 0{,}80 \cdot H\right]$.
   - **Ponto Alvo (`PEITO`)**: padrão `0.55` $\rightarrow y_{\text{alvo}} = y_1 + 0{,}55 \cdot H$.
   - **Faixa Horizontal**: $x_1 \le x_{\text{centro\_colete}} \le x_2$.

Havendo múltiplos operários compatíveis, o EPI é atribuído exclusivamente ao `melhor_operario` de menor distância euclidiana entre o centro do EPI $(x_{\text{EPI}}, y_{\text{EPI}})$ e o ponto alvo $(x_{\text{operario}}, y_{\text{alvo}})$, onde $x_{\text{operario}} = \frac{x_1 + x_2}{2}$:

$$
d = \sqrt{(x_{\text{EPI}} - x_{\text{operario}})^2 + (y_{\text{EPI}} - y_{\text{alvo}})^2}
$$

#### Fiscalização de Área de Risco, Classificação, Tracking e Persistência
- **Área de Risco (`_verificar_area_risco`)**: Verifica se o centroide do operário $\left(\frac{px_1 + px_2}{2}, \frac{py_1 + py_2}{2}\right)$ está contido em `[rx1, ry1, rx2, ry2]` obtido via callback `obter_area_risco()`.
- **Logs Periódicos (`_analisar_seguranca`)**: Emite alertas independentes via callback `log` respeitando `_TEMPO_ESPERA = 5` segundos.
- **Serialização Unificada (`_montar_dados_frame`)**: Gera a lista de dicionários de todos os operários do quadro (`box_pessoa`, `box_capacete`, `box_colete`, confianças, `tipo_infracao`, `id` e `principal`), reutilizada tanto pelo HUD ao vivo (`caixas_inferencia`) quanto pela coluna JSON `deteccoes_frame` salva no SQLite.
- **Tracking e Cooldown (`_rastrear_operarios` & `_filtrar_salvamento`)**:
  - Associa centroides entre quadros com distância euclidiana $< 120$ px (`_DISTANCIA_MAXIMA = 120`), expurgando IDs ausentes há mais de `20 s`.
  - Respeita intervalo mínimo de `20 s` entre gravações por ID. Somente quando o operário não está seguro e elegível para persistência, `_filtrar_salvamento` codifica o array BGR limpo em JPEG (`quality=85`) e aciona `Banco.salvar_ocorrencias()`, atualizando `ultimo_salvamento` apenas mediante retorno `True`.
- **Projeção 3D e Snapshot de Calibração**:
  - **`_enviar_dados_3d`**: Projeta a base `((x1 + x2) / 2, y2)` via `Homografia.pixel_para_metro(base_operario)` e emite `enviar_operarios_3d` apenas quando há coordenadas válidas (`if not dados_3d: return`).
  - **`capturar_imagem()`**: Lê `self._frame_atual` sob `self._lock` e comprime em JPEG (`quality=85`) para a rota `GET /foto_calibrar`, sem concorrer diretamente pelo dispositivo `/dev/video0`.

---

### 6. Homografia e Projeção 3D (`visao/homografia.py`)

O módulo [`python/visao/homografia.py`](python/visao/homografia.py) encapsula na classe `Homografia` a transformação projetiva 2D (pixels) $\rightarrow$ 2D (plano $XZ$ em metros no Three.js) utilizando **NumPy** puro:

- **Cálculo DLT/SVD (`_calibrar`)**: Monta a matriz `float64` $8 \times 9$ do sistema homogêneo $A h = 0$ a partir dos 4 pares de pontos e resolve via `np.linalg.svd(A)`, normalizando $H_{3\times 3}$ por $H_{2,2}$ ($|H_{2,2}| > 10^{-9}$).
- **Mapeamento de Cantos**: Associa os 4 pontos clicados na foto a $((0, 0),\; (\text{largura}, 0),\; (\text{largura}, \text{comprimento}),\; (0, \text{comprimento}))$.
- **Encapsulamento (*Tell, Don't Ask*)**:
  - `pixel_para_metro(base_operario)` aplica internamente `self._matriz_atual @ [bx, by, 1.0]`, retornando `(x/w, z/w)` em metros (ou `None` se não calibrada ou $|w| < 10^{-9}$).
  - `obter_calibracao() -> dict | None` expõe com segurança `{"pontos_foto", "largura", "comprimento"}` ao `Servidor`.
  - `salvar_calibracao` e `carregar_calibracao` gerenciam a persistência em `<caminho_pendrive>/dados.json` validando a unidade USB via callback `verificar_pendrive`.

---

### 7. Autenticação e Segurança Criptográfica (`web/seguranca.py` & `config.py`)

O módulo [`python/web/seguranca.py`](python/web/seguranca.py) define a classe `Seguranca`, protegendo o desbloqueio inicial do painel e a pausa/retomada da câmera sem armazenar senhas em texto puro:

- **Encapsulamento com *Name Mangling***: Recebe `salt_salvo: bytes` e `hash_salvo: bytes` injetados pela `main.py` a partir do arquivo não versionado `python/config.py`, armazenando-os em `self.__salt_salvo` e `self.__hash_salvo`.
- **Validação Defensiva e Derivação `scrypt`**: Em `validar_senha(senha_digitada) -> bool`, rejeita imediatamente entradas não textuais (`not isinstance(senha_digitada, str)`), deriva o hash da tentativa com `hashlib.scrypt(..., n=16384, r=8, p=1)` e compara em tempo constante via `secrets.compare_digest`.

---

### 8. Servidor de Aplicação e Barramento em Tempo Real (`web/servidor.py`)

O módulo [`python/web/servidor.py`](python/web/servidor.py) define a classe `Servidor` sobre o brick `WebUI` (FastAPI + Socket.IO), livre de imports dos demais pacotes do projeto:

- **Ciclo de Vida em Duas Fases**: `__init__()` inicializa apenas `WebUI()` e o estado privado da área de risco (`box_risco`, `risco`), expondo imediatamente os métodos emissores/consultores (`enviar_log`, `enviar_frame_camera`, `enviar_caixas`, `enviar_operarios_3d` e `obter_area_risco`). Após a criação dos serviços na `main.py`, `conectar_rotas(...)` vincula as instâncias e aciona `_registrar_websockets()` e `_registrar_rotas_http()`.
- **Isolamento por Sessão vs. Broadcast**: Eventos sensíveis ou de resposta individual (`liberado`, `rejeitado`, `estado_camera_negada`, `estado_camera_erro`, `dados_salvos`) utilizam `room=cliente`. Eventos operacionais e de streaming (`frame_camera`, `caixas_inferencia`, `estado_camera_aprovado`, `estado_camera`, `box_risco`, `calibracao_3d`, `operarios_3d`, `log_deteccao`) são transmitidos em broadcast.
- **Desacoplamento HTTP**: `enviar_imagem_jpeg(nome_foto)` consulta o caminho validado em `Banco.pegar_foto(nome_foto)` e constrói o `FileResponse` na camada web, mantendo `sistema/banco.py` isento de dependências do FastAPI.

---

### 9. Persistência e Agregação de Ocorrências (`sistema/banco.py`)

O módulo [`python/sistema/banco.py`](python/sistema/banco.py) implementa a classe `Banco` em Python puro + `sqlite3`:

- **Validação USB e *Throttle* de Logs de Falha (5 s)**: Em `salvar_ocorrencias`, verifica a montagem do pendrive e a inicialização da tabela `ocorrencias`. Caso o pendrive esteja desconectado ou ocorra falha de SQLite/I/O, retorna `False` imediatamente, mas limita a emissão dos logs `[ERRO]: Pendrive não encontrado`, `[ERRO]: Banco de dados não iniciado` e `[ERRO]: Falha ao abrir o arquivo para gravar a imagem` a 1 aviso a cada **5 segundos** (`_ultimo_aviso_pendrive`, `_ultimo_aviso_banco`, `_ultimo_aviso_arquivo`).
- **Gravação Transacional com Rollback Físico**: Grava os bytes JPEG limpos em `<caminho_pendrive>/evidencias/foto_{timestamp_unix}_{tipo_infracao}_{posicao_operario}.jpg` e executa o `INSERT` no SQLite com `deteccoes_frame` serializado em JSON. Se o `INSERT` falhar (`sqlite3.Error`), remove o arquivo JPEG recém-criado para impedir arquivos órfãos.
- **Proteção contra *Directory Traversal***: Tanto `pegar_foto(nome_foto)` quanto `excluir_ocorrencias(imagem_deletar, id)` sanitizam o nome do arquivo com `os.path.basename(...)`.
- **Agregação Analítica**: `calcular_dados_dashboard()` computa `total_observacoes`, `resumo_conformidade` (`collections.Counter`), `taxa_conformidade` (em `%`, 1 casa decimal) e `eventos_recentes` (`ORDER BY id DESC`).

---

### 10. Telemetria de Hardware e Monitoramento USB (`sistema/telemetria.py` & `sistema/pendrive.py`)

- **`sistema/pendrive.py`**: Função utilitária pura `verificar_pendrive(caminho_pendrive: str) -> bool` (`os.path.ismount`), injetada pela `main.py` em `Homografia`, `Banco` e `Telemetria`.
- **`sistema/telemetria.py` (Classe `Telemetria`)**:
  - Executa o aquecimento não bloqueante `psutil.cpu_percent(interval=None)` no `__init__`.
  - **`mapear_sensores_cpu()`**: Varre `/sys/class/thermal/thermal_zone*/type` uma única vez no boot localizando dinamicamente os clusters `("cpuss0-thermal", "cpuss1-thermal")` do SoC QRB2210, reduzindo cada leitura térmica em `_obter_temp_cpu()` para **`< 2 ms`** (contornando o bloqueio de ~5 s do `psutil.sensors_temperatures()` no driver Wi-Fi `ath10k_hwmon`).
  - **`coletar_telemetria()`**: Consolida uso/temperatura de CPU, RAM usada/total em GiB e status/espaço livre e total do pendrive USB para a rota `GET /telemetria_placa`.

---

## 🗄️ Modelagem de Dados (SQLite e JSON)

### Tabela SQLite (`ocorrencias`)

O banco de dados reside em `/app/pendrive/seguranca.db` e contém a tabela `ocorrencias`:

```sql
CREATE TABLE IF NOT EXISTS ocorrencias (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    tipo_infracao TEXT NOT NULL,
    posicao_x REAL,
    posicao_y REAL,
    conf_pessoa REAL NULL,
    conf_capacete REAL NULL,
    conf_colete REAL NULL,
    deteccoes_frame TEXT,
    caminho_foto TEXT
);
```

### Dicionário de Dados

| Coluna | Tipo | Nulo | Descrição |
| :--- | :---: | :---: | :--- |
| `id` | `INTEGER` | Não | Chave primária autoincrementada identificadora do registro. |
| `timestamp` | `TEXT` | Não | Data e hora da detecção no padrão ISO 8601 (`YYYY-MM-DDTHH:MM:SS`). |
| `tipo_infracao` | `TEXT` | Não | Classificação da ocorrência (`Operario na area de risco`, `Sem colete`, `Sem capacete` ou `Sem capacete e colete`). |
| `posicao_x` | `REAL` | Sim | Coordenada horizontal do centroide do operário em pixels: $(x_1 + x_2) / 2$. |
| `posicao_y` | `REAL` | Sim | Coordenada vertical do centroide do operário em pixels: $(y_1 + y_2) / 2$. |
| `conf_pessoa` | `REAL` | Sim | Pontuação de confiança da detecção da pessoa ($0.00$ a $1.00$). |
| `conf_capacete` | `REAL` | Sim | Pontuação de confiança da detecção do capacete atribuído ($0.00$ a $1.00$, ou `NULL`). |
| `conf_colete` | `REAL` | Sim | Pontuação de confiança da detecção do colete atribuído ($0.00$ a $1.00$, ou `NULL`). |
| `deteccoes_frame` | `TEXT` | Sim | Lista serializada em JSON contendo todas as pessoas e EPIs detectados no mesmo frame (desserializada como array pela API, com fallback `[]`). |
| `caminho_foto` | `TEXT` | Sim | Caminho absoluto do arquivo JPEG salvo no pendrive (retornado pela API apenas como nome do arquivo via `os.path.basename`). |

#### Estrutura JSON de `deteccoes_frame`

Cada objeto dentro do array `deteccoes_frame` (gerado por `Deteccao._montar_dados_frame`) descreve um operário presente no quadro capturado, servindo tanto ao HUD ao vivo quanto à renderização de caixas clicáveis na Galeria sobre o JPEG original limpo:

```json
[
  {
    "box_pessoa": [142, 69, 334, 479],
    "box_capacete": [195, 72, 278, 140],
    "box_colete": [170, 190, 305, 340],
    "conf_pessoa": 0.90,
    "conf_capacete": 0.87,
    "conf_colete": 0.84,
    "tipo_infracao": "Operario seguro",
    "id": 0,
    "principal": false
  },
  {
    "box_pessoa": [391, 2, 501, 479],
    "box_capacete": null,
    "box_colete": null,
    "conf_pessoa": 0.60,
    "conf_capacete": null,
    "conf_colete": null,
    "tipo_infracao": "Sem capacete e colete",
    "id": 1,
    "principal": true
  }
]
```

### Arquivo de Calibração 3D (`dados.json`)

Persistido em `/app/pendrive/dados.json` (via `config.CAMINHO_PENDRIVE`) pela classe `Homografia`:

```json
{
  "pontos_foto": [[210, 215], [510, 210], [600, 405], [120, 410]],
  "largura": 4.0,
  "comprimento": 3.0
}
```

---

## 💻 Interface do Usuário (Frontend SPA)

A interface web foi projetada como uma Single Page Application moderna, responsiva e de alto contraste, desenvolvida em Vanilla JavaScript modular (ES6 Modules divididos em `core/`, `componentes/`, `telas/` e `utils/`) e CSS modular orquestrado por **CSS Cascade Layers** (`@layer global, telas` em [`assets/css/style.css`](assets/css/style.css)), sem *bundlers* externos e com todas as bibliotecas hospedadas localmente em `assets/libs/`.

### Fluxo de Telas e Navegação

```text
                      ┌───────────────────────────┐
                      │      Tela de Bloqueio     │
                      │     (#tela-bloqueio)      │
                      └─────────────┬─────────────┘
                                    │ Senha correta (WS: liberado)
                                    ▼
  ┌─────────────────────────────────────────────────────────────────────────┐
  │                 Barra Lateral Persistente (#barra-lateral)              │
  │ [Câmera] [Dashboard] [Galeria] [Modelo 3D] │ [Telemetria] │ [Bloquear]  │
  └───┬──────────┬──────────┬──────────┬───────┴──────┬───────┴──────┬──────┘
      │          │          │          │              │ Hover        └──> #tela-bloqueio
      ▼          ▼          ▼          ▼              ▼
┌───────────┐┌────────┐┌────────┐┌────────┐  ┌──────────────────┐
│  Câmera   ││ Painel ││Galeria ││ Modelo │  │    Popover de    │
│ + HUD CSS ││Analít. ││  de    ││   3D   │  │    Telemetria    │
│(#video-   ││(#dash- ││Infrač. ││(#tela- │  │(#painel-         │
│ camera)   ││ board) ││(#capt.)││  3d)   │  │ telemetria)      │
└─────┬─────┘└───┬────┘└───┬────┘└───┬────┘  └──────────────────┘
      │          │         │         ▲ Botão "Calibrar" / "Voltar"
      │ Pausar/  │ Botão   │ Clique  ▼
      │ Retomar  │Exportar │ no Card ┌─────────────────┐
      ▼          ▼         ▼         │  Calibração 3D  │
┌───────────┐┌────────┐┌────────┐    │ (#tela-calibrar)│
│Modal Senha││ Modal  ││Modal de│    └─────────────────┘
│  Câmera   ││Exportar││Detalhes│
│(#campo-   ││(#modos-││(#mostr.│
│senha-cam.)││export.)││dados..)│
└───────────┘└───┬────┘└───┬────┘
                 │         │ Botão "Deletar"
                 ▼         ▼
            [CSV / PDF] ┌─────────────┐
                        │ Confirmação │
                        │  de Delete  │
                        │(#permissao- │
                        │   apagar)   │
                        └─────────────┘
```

### Componentes e Recursos Visuais

1. **Tela de Bloqueio (`telas/tela_bloqueio.js`)**:
   - Bloqueio inicial compulsório ao carregar a aplicação (a barra lateral permanece oculta via CSS `:has()`), com suporte à tecla `Enter`, `.trim()` e mensagem temporizada de erro `#mensagem-erro`.
2. **Barra Lateral de Navegação (`#barra-lateral`)**:
   - Barra fixa à esquerda (`82 px`, convertida em barra inferior horizontal em telas $\le 820\text{ px}$) com tooltips, destaque azul-ciano na rota ativa, acesso ao Popover de Telemetria (`#botao-telemetria`) e bloqueio imediato (`#bloquear`).
3. **Painel Flutuante de Telemetria da Placa (`componentes/telemetria_placa.js` & `telemetria_placa.css`)**:
   - Acionado por `mouseenter` / `mouseleave` sobre `#container-telemetria`, com moldura azul animada e polling HTTP de `1000 ms` ativo somente enquanto aberto (protegido pela flag `buscandoDados`), exibindo métricas da **Arduino UNO Q** (CPU %, Temperatura °C, RAM usada/total) e do **Pendrive** (status, capacidade e espaço livre).
4. **Tela da Câmera ao Vivo com Palco em 3 Camadas (`telas/camera/tela_camera.js`, `tela_canvas.js` & `tela_camera.css`)**:
   - O contêiner `.video-container` (`640×480` px, responsivo com `aspect-ratio: 640 / 480` em telas menores e bordas arredondadas de `14 px`) empilha três camadas sincronizadas:
     1. **`<img id="video">` (`z-index: 1`)**: Recebe os quadros JPEG Base64 a **15 FPS** via evento WebSocket `frame_camera` (permanecendo invisível com `opacity: 0` quando sem atributo `src`).
     2. **`<div id="overlay-camera">` (`z-index: 2`, `pointer-events: none`)**: HUD vetorial alimentado pelo evento `caixas_inferencia`, posicionando caixas em `%` (`x / 640 * 100%`, `y / 480 * 100%`):
        - **Operários (`.box-camera-operario`)**: etiqueta interna `.box-camera-badge` (`#0`, `#1`...) e variação visual por conformidade — **`.seguro`** (verde para `Operario seguro`), **`.alerta`** (amarelo para `Sem capacete` ou `Sem colete`) e **`.perigo`** (vermelho pulsante `pulsarBoxPerigo` para `Operario na area de risco` ou `Sem capacete e colete`).
        - **EPIs (`.box-camera-epi`)**: caixas tracejadas para capacete (`.box-camera-capacete`) e colete (`.box-camera-colete`).
     3. **`<canvas id="area-risco">` (`z-index: 3`, `640×480`)**: Camada superior interativa (`cursor: crosshair`) onde o operador desenha o retângulo translúcido vermelho da área de risco (ignorando cliques acidentais $< 5\text{ px}$), com sincronização inicial (`retornar_box_risco`) e botão `#limpar-box`.
   - **Controle Autenticado de Pausa/Retomada (`#controle-camera`)**: Abre o modal `#campo-senha-camera`, limpa imediatamente o HUD `#overlay-camera` ao pausar, exibe o banner pulsante `MONITORAMENTO PAUSADO` (`#mensagem-monitoramento`) e o toast `#mensagem-camera`.
   - **Console Lateral de Logs (`#logs` / `#mostrar-logs`)**: Exibe mensagens em tempo real (`log_deteccao`) com botão `#limpar-logs`.
5. **Monitoramento Espacial 3D (`telas/3d/tela_3d.js`)**:
   - Cena WebGL em **Three.js** + `OrbitControls` 100% offline, redimensionando piso e grade dinamicamente conforme `calibracao_3d` (padrão inicial `4 × 3 m`) e renderizando cada operário (`operarios_3d`) como cilindro (`r = 0,25 m`, `h = 1,7 m`) com interpolação linear (`0.15`/frame), expiração automática em `1,5 s` e cores **Conforme (`#00e676`)**, **Parcial (`#ffab00`)** e **Risco (`#ff1744`)**.
6. **Calibração do Espaço 3D (`telas/3d/calibrar_3d.js`)**:
   - Carrega snapshot instantâneo via `/foto_calibrar?t=<timestamp>`, permite marcar 4 pontos no chão convertidos para a resolução real da imagem (`naturalWidth × naturalHeight`), valida largura e comprimento em metros (`> 0`) e aguarda confirmação `dados_salvos` do servidor.
7. **Painel Analítico / Dashboard e Exportação Offline (`telas/dashboard/`)**:
   - 4 KPIs, gráfico de rosca Chart.js, tabela `sticky` de eventos recentes e exportação 100% client-side em **CSV** (`dados_dashboard.csv`, UTF-8 BOM com `;`) e **PDF** (`relatorio_dashboard.pdf`, jsPDF + AutoTable + snapshot do gráfico com ajuste instantâneo de contraste da legenda).
8. **Galeria de Evidências e Modal Multi-operário (`telas/galeria/`)**:
   - Grade com `loading="lazy"` e modal ampliado em 3 camadas com caixas `<button class="box-operario">` clicáveis sobre a foto limpa, seleção automática do infrator `principal: true`, atualização dinâmica de metadados e barras de confiança (**Alta $\ge 75\%$**, **Média $\ge 50\%$**, **Baixa $< 50\%$**) e exclusão confirmada (`#permissao-apagar`).

### Sprite de Ícones Vetoriais SVG

O arquivo [`assets/icones.svg`](assets/icones.svg) reúne **24 ícones vetoriais** nativos e leves, garantindo operação 100% offline sem fontes externas (`#escudo`, `#camera`, `#clipboard`, `#alerta`, `#tendencia`, `#relogio`, `#grafico`, `#tabela`, `#mouse`, `#limpar`, `#cadeado`, `#imagem`, `#atualizar`, `#voltar`, `#fechar`, `#confere`, `#x`, `#dashboard`, `#cubo-3d`, `#calibrar`, `#enviar`, `#play`, `#placa` e `#baixar`).

---

## 📡 Protocolos de Comunicação e APIs

### Rotas HTTP REST (FastAPI)

Registradas em `Servidor._registrar_rotas_http()` ([`python/web/servidor.py`](python/web/servidor.py)):

| Método | Rota | Parâmetros | Tipo Retorno | Descrição |
| :---: | :--- | :--- | :---: | :--- |
| `GET` | `/foto/{nome_foto}` | `nome_foto` (path) | `image/jpeg` | Consulta `Banco.pegar_foto` (sanitizado com `os.path.basename`) e retorna a imagem via `FileResponse` (ou `"Foto não encontrada"` se ausente). |
| `GET` | `/listar_ocorrencias` | N/A | `application/json` | Retorna a lista completa de ocorrências do SQLite ordenada por `id DESC`, com `caminho_foto` reduzido ao basename e `deteccoes_frame` desserializado. |
| `GET` | `/foto_calibrar` | N/A | `image/jpeg` | Codifica o último quadro em memória (`Deteccao.capturar_imagem`, JPEG `quality=85`) para a calibração 3D. Retorna HTTP `503` se a câmera estiver pausada ou sem quadro disponível. |
| `GET` | `/dashboard_dados` | N/A | `application/json` | Retorna total de observações, resumo quantitativo, taxas percentuais e eventos recentes (`Banco.calcular_dados_dashboard`). |
| `GET` | `/telemetria_placa` | N/A | `application/json` | Retorna uso/temperatura de CPU, RAM usada/total (GiB) e status/espaço do pendrive (`Telemetria.coletar_telemetria`). |
| `DELETE` | `/excluir_ocorrencias` | `imagem_deletar` (query),<br>`id` (query) | `application/json` (`null`) | Remove o arquivo JPEG correspondente no pendrive (`os.path.basename`) e apaga o registro pelo `id` no SQLite (`Banco.excluir_ocorrencias`). |

---

### Mensageria WebSocket (`WebUI`)

Comunicação bidirecional baseada em Socket.IO gerenciada pela classe `Servidor` ([`python/web/servidor.py`](python/web/servidor.py)) — **8 eventos recebidos** e **13 eventos emitidos**:

| Evento | Direção | Escopo | Payload | Descrição |
| :--- | :---: | :---: | :--- | :--- |
| `senha` | Cliente ➔ Servidor | — | `{"senha": "<string>"}` | Submete a senha da tela de bloqueio para validação via `Seguranca.validar_senha`. |
| `liberado` | Servidor ➔ Cliente | `room=cliente` | `{}` | Autoriza a navegação para a tela da câmera apenas na sessão solicitante. |
| `rejeitado` | Servidor ➔ Cliente | `room=cliente` | `{}` | Indica senha inválida no login e exibe o alerta de erro. |
| `frame_camera` | Servidor ➔ Cliente | Broadcast | `{"frame": "<base64_jpeg>"}` | Transmite continuamente os quadros da câmera (~15 FPS, JPEG `quality=55`) a partir da thread `iniciar_camera`. |
| `caixas_inferencia` | Servidor ➔ Cliente | Broadcast | `{"operarios": [...]}` | Transmite as caixas delimitadoras, IDs rastreados, EPIs associados e classificações a partir da thread `iniciar_deteccao` para o HUD `#overlay-camera`. |
| `area_marcada` | Cliente ➔ Servidor | — | `{"x1": N, "y1": N, "x2": N, "y2": N}` | Define e ativa as coordenadas do retângulo de área de risco. |
| `limpar_box_risco` | Cliente ➔ Servidor | — | `{}` | Desativa e limpa a área de risco (`box_risco = None`, `risco = False`). |
| `retornar_box_risco` | Cliente ➔ Servidor | — | `{}` | Solicita as coordenadas atuais da área de risco ativa no backend. |
| `box_risco` | Servidor ➔ Cliente | Broadcast | `[x1, y1, x2, y2]` ou `null` | Retorna as coordenadas da área de risco para sincronização do canvas. |
| `alternar_estado_camera` | Cliente ➔ Servidor | — | `{"senha": "<string>"}` | Solicita pausa ou retomada da câmera/inferência mediante senha. |
| `estado_camera_aprovado` | Servidor ➔ Cliente | Broadcast | `{"estado": <bool>}` | Confirma a alternância (`true` = pausada, `false` = ativa), atualizando botão, banner e limpando o HUD ao pausar. |
| `estado_camera_negada` | Servidor ➔ Cliente | `room=cliente` | `{}` | Indica senha inválida na tentativa de pausar/retomar a câmera. |
| `estado_camera_erro` | Servidor ➔ Cliente | `room=cliente` | `{}` | Notifica falha no hardware ao tentar pausar/retomar a câmera (`alternar_pausa()` retornou `None`). |
| `retornar_estado_camera` | Cliente ➔ Servidor | — | `{}` | Solicita o estado atual de pausa da câmera (disparado no `DOMContentLoaded`). |
| `estado_camera` | Servidor ➔ Cliente | Broadcast | `{"estado": <bool>}` | Sincroniza silenciosamente botão, banner e HUD com o estado atual da câmera. |
| `dados_calibracao` | Cliente ➔ Servidor | — | `{"pontos_foto": [[x,y], ...], "largura": N, "comprimento": N}` | Envia os 4 pontos e dimensões reais em metros para cálculo e persistência da homografia. |
| `dados_salvos` | Servidor ➔ Cliente | `room=cliente` | `{"sucesso": <bool>}` | Confirma ao cliente solicitante se a calibração 3D foi gravada com sucesso no pendrive. |
| `retornar_calibracao` | Cliente ➔ Servidor | — | `{}` | Solicita a calibração 3D ativa em memória ao abrir `#tela-3d`. |
| `calibracao_3d` | Servidor ➔ Cliente | Broadcast | `{"pontos_foto": [...], "largura": N, "comprimento": N}` | Retorna os parâmetros de calibração para redimensionar piso e grade no Three.js. |
| `operarios_3d` | Servidor ➔ Cliente | Broadcast | `[{"id": N, "x": N, "z": N, "tem_capacete": bool, "tem_colete": bool, "risco": bool}, ...]` | Transmite posições em metros (2 casas decimais) e status dos operários projetados pela homografia. |
| `log_deteccao` | Servidor ➔ Cliente | Broadcast | `<string de texto>` | Transmite mensagens operacionais e alertas de segurança em tempo real para o console lateral. |

---

### Padronização dos Logs do Sistema

#### Logs transmitidos via WebSocket (`Servidor.enviar_log`)
- `[OK]: Operario com todos os EPIs e seguro!`
- `[ALERTA]: Operario na posição (...) identificado sem colete!`
- `[ALERTA]: Operario na posição (...) identificado sem capacete!`
- `[ALERTA]: Operario na posição (...) está em área de risco!`
- `[SUCESSO]: Camera pausada` / `[SUCESSO]: Camera retomada`
- `[ERRO]: Falha ao alternar o estado da camera`
- `[SUCESSO]: Pontos de configuração do 3D salvos` / `[ERRO]: Falha ao salvar pontos de configuração do 3D`
- `[AVISO]: Sem configurações salvas para o 3D`
- `[SUCESSO]: Pendrive conectado` / `[ERRO]: Pendrive não encontrado` *(throttle de 5 s)*
- `[BANCO]: Tabela de ocorrências pronta!` / `[ERRO]: Banco de dados não iniciado` *(throttle de 5 s)*
- `[SUCESSO]: Imagem salva!` / `[ERRO]: Falha ao abrir o arquivo para gravar a imagem` *(throttle de 5 s)*
- `[ERRO]: Falha no banco de dados | detalhes do erro: <mensagem>`
- `[AVISO]: Deletando imagem capturada do sistema`
- `[AVISO]: Não existe registros nesse caminho!`

#### Logs locais exclusivos do console do backend (`stdout`)
- `main.py`: `[ERRO]: Não foi possivel acessar a câmera` / `[DETALHES]: <erro>` (seguido de `sys.exit(1)`).
- `visao/detector.py`: `[ERRO]: Falha na captura do frame` / `[ERRO DETECCAO]: <erro>` e impressão do dicionário `_dados_operario` ao registrar salvamento.
- `visao/homografia.py`: `[SUCESSO]: Arquivo salvo`, `[SUCESSO]: Arquivo JSON carregado`, `[ERRO]: Matriz vazia`, `[ERRO]: Falha ao montar o pendrive`, `[ERRO]: Arquivo não encontrado`, `[ERRO]: Erro ao carregar o arquivo JSON`.
- `sistema/telemetria.py`: `[ERRO]: Não foi possivel ler os arquivos do sistema`, `[ERRO]: Não foi possivel ler a temperatura`, `[ERRO]: Não foi possivel pegar os dados de armazenamento do pendrive`.

---

## 🚀 Guia de Configuração e Execução

### Pré-requisitos

1. Placa **Arduino UNO Q** acessível na rede local via **SSH**, alimentada por uma **fonte de 5V / 3A** para garantir estabilidade operacional (inferência neural NCNN + câmera USB + pendrive).
2. Software **Arduino App Lab** instalado e configurado.
3. Bibliotecas Python **NumPy**, **psutil** e **ncnn**, declaradas em [`python/requirements.txt`](python/requirements.txt) e instaladas automaticamente no contêiner Docker do Arduino App Lab (junto ao **OpenCV** já presente na imagem base).
4. Modelo YOLOv11n convertido para NCNN (`.ncnn.param` e `.ncnn.bin`) presente em `python/modelos/`.
5. Câmera USB compatível conectada à placa (`/dev/video0`, índice `0`).
6. Pendrive USB formatado (FAT32 ou ext4) montado em `/app/pendrive` (armazena `seguranca.db`, `evidencias/` e `dados.json`).

### Configuração de Credenciais e Parâmetros

Por segurança, `python/config.py` não é versionado pelo Git (incluso em `.gitignore`). Ele armazena exclusivamente o **hash e o salt `scrypt` em `bytes`**, as **constantes anatômicas** e o ponto de montagem do pendrive:

1. Duplique [`python/config.example.py`](python/config.example.py) para `python/config.py`:
   ```bash
   cp python/config.example.py python/config.py
   ```
2. Gere o `SALT_SALVO` (16 bytes aleatórios) e o `HASH_SALVO` em um terminal Python:
   ```python
   import hashlib, os

   senha = "sua_senha_secreta_aqui"
   salt = os.urandom(16)
   hash_gerado = hashlib.scrypt(senha.encode("utf-8"), salt=salt, n=16384, r=8, p=1)

   print("SALT_SALVO =", repr(salt))
   print("HASH_SALVO =", repr(hash_gerado))
   ```
3. Preencha `python/config.py` com os valores reais:
   ```python
   # Credenciais pré-derivadas (bytes)
   HASH_SALVO = b"..."
   SALT_SALVO = b"..."

   # Região corporal (fração da altura da bounding box do operário)
   CABECA = (-0.15, 0.35)
   TRONCO = (0.36, 0.80)

   # Centro alvo das regiões corporais (fração da altura)
   TESTA_OPERARIO = 0.10
   PEITO = 0.55

   # Ponto de montagem do pendrive USB no contêiner
   CAMINHO_PENDRIVE = "/app/pendrive"
   ```

### Executando no Arduino App Lab

1. Alimente a **Arduino UNO Q** com a câmera USB e o pendrive conectados (montado em `/app/pendrive`).
2. Abra o **Arduino App Lab**, conecte-se à placa via **SSH** e abra a pasta `Projeto-TCC`.
3. Clique em **Run**. O contêiner validará as dependências de [`python/requirements.txt`](python/requirements.txt), mapeará os sensores térmicos da CPU, carregará o modelo YOLOv11n no motor NCNN, restaurará `dados.json` (se existir), inicializará a câmera USB, disparará as threads de stream e detecção e subirá o servidor web.
4. Acesse no navegador o endereço informado no console (ex.: `http://<ip-da-placa>:7000`) e insira a senha configurada para desbloquear o painel.

### Calibrando o Espaço 3D

1. Com a **câmera ativa (não pausada)** e o **pendrive montado**, acesse **Modelo 3D** (`#modelo-3d`) na barra lateral e clique em **Calibrar** (`#calibrar-3d`).
2. Sobre o quadro capturado, marque **4 pontos no plano do chão** formando um retângulo real na ordem sequencial:
   - **Ponto 1** $\rightarrow (0,\; 0)$ *(canto fundo-esquerdo)*
   - **Ponto 2** $\rightarrow (\text{largura},\; 0)$ *(canto fundo-direito)*
   - **Ponto 3** $\rightarrow (\text{largura},\; \text{comprimento})$ *(canto frontal-direito)*
   - **Ponto 4** $\rightarrow (0,\; \text{comprimento})$ *(canto frontal-esquerdo)*
3. Informe **largura** e **comprimento** reais em metros (`> 0`) e clique em **Enviar**. Após o toast de confirmação (`dados_salvos`), clique em **Voltar** para visualizar a projeção 3D calibrada.

---

### Ajustes e Calibração de Parâmetros

| Parâmetro | Arquivo / Referência | Padrão | Descrição do Impacto |
| :--- | :--- | :---: | :--- |
| **Resolução de Captura** | [`python/main.py`](python/main.py) — `Camera(..., resolution=...)` | `(640, 480)` | Resolução nativa da câmera USB (alinhada ao `.video-container`, `#overlay-camera` e `#area-risco`). |
| **Taxa de Quadros (FPS)** | [`python/main.py`](python/main.py) — `Camera(..., fps=...)` | `15` | Taxa de captura da câmera USB transmitida pela thread `iniciar_camera`. |
| **Tentativas de Conexão** | [`python/main.py`](python/main.py) — `camera.first_connection_max_retries` | `2` | Limita as retentativas da `base_camera` ao iniciar ou retomar uma câmera desconectada. |
| **Espera em Pausa** | [`python/visao/camera.py`](python/visao/camera.py) — `CameraPausavel.capture` | `0.3` s | Intervalo de `time.sleep` enquanto a câmera está pausada para evitar *busy-wait*. |
| **Entrada do Modelo YOLO** | [`python/visao/modelo_yolo.py`](python/visao/modelo_yolo.py) — `_tamanho_entrada` | `320 × 320` | Dimensão de entrada com *Letterbox* (`320×240` + bordas `40 px`) para o `ModeloYoloNCNN`. |
| **Limiar de Confiança** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., confianca=...)` | `0.4` | Confiança mínima exigida por classe antes da etapa de NMS. |
| **Limiar de NMS (IoU)** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., limiar_nms=...)` | `0.45` | Sobreposição máxima permitida entre caixas da mesma classe em `_nms_numpy`. |
| **Threads NCNN (OpenMP)** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., num_threads=...)` | `3` | Núcleos Cortex-A53 dedicados à IA (mantendo 1 núcleo livre para stream/WebUI), com `lightmode=True` e `openmp_blocktime=0`. |
| **Qualidade JPEG (Stream)** | [`python/visao/detector.py`](python/visao/detector.py) — `iniciar_camera` | `55` | Compressão dos quadros ao vivo enviados via WebSocket (`frame_camera`) para baixa latência. |
| **Qualidade JPEG (Evidência/3D)** | [`python/visao/detector.py`](python/visao/detector.py) — `_filtrar_salvamento` / `capturar_imagem` | `85` | Qualidade das fotos limpas gravadas no pendrive e do snapshot de `/foto_calibrar`. |
| **Throttle de Logs e Erros** | [`python/visao/detector.py`](python/visao/detector.py) & [`python/sistema/banco.py`](python/sistema/banco.py) | `5` s | Intervalo mínimo entre lotes de logs de detecção e entre avisos repetidos de erro de pendrive/banco. |
| **Distância de Tracking** | [`python/visao/detector.py`](python/visao/detector.py) — `_DISTANCIA_MAXIMA` | `120` px | Distância euclidiana máxima (`< 120`) entre centroides para preservar o mesmo `#ID` entre quadros. |
| **Timeout / Cooldown por ID** | [`python/visao/detector.py`](python/visao/detector.py) — `_rastrear_operarios` | `20` s | Tempo para expurgo de operários ausentes e intervalo mínimo entre gravações para o mesmo `#ID`. |
| **Zonas Anatômicas** | `python/config.py` — `CABECA`, `TRONCO`, `TESTA_OPERARIO`, `PEITO` | `(-0.15, 0.35)`, `(0.36, 0.80)`, `0.10`, `0.55` | Frações verticais da caixa do operário injetadas em `Deteccao` para validar e associar EPIs. |
| **Sensores Térmicos da CPU** | [`python/sistema/telemetria.py`](python/sistema/telemetria.py) — `_SENSORES_CPU` | `("cpuss0-thermal", "cpuss1-thermal")` | Sensores `sysfs` mapeados no boot para leitura instantânea da temperatura do SoC. |
| **Polling da Telemetria** | [`assets/js/componentes/telemetria_placa.js`](assets/js/componentes/telemetria_placa.js) | `1000` ms | Frequência de consulta a `GET /telemetria_placa` enquanto o popover está aberto. |
| **Cena 3D (Piso / Suavização / Expiração)** | [`assets/js/telas/3d/tela_3d.js`](assets/js/telas/3d/tela_3d.js) | `4×3` m / `0.15` / `1500` ms | Piso inicial antes da calibração, fator de interpolação por frame e remoção por inatividade. |

---

## 👥 Autoria e Créditos

Projeto desenvolvido como Trabalho de Conclusão de Curso (**TCC**) por:

- **Lucas Perine** ([GitHub](https://github.com/LucasPerine93))
- **Victor Rodrigues** ([GitHub](https://github.com/victorvrf))

**Foco da Pesquisa**: Aplicação prática de Inteligência Artificial Embarcada (Edge AI), Arquitetura de Software Concorrente e Visão Computacional na mitigação de acidentes de trabalho e automação da fiscalização de conformidade em ambientes industriais de alto risco.
