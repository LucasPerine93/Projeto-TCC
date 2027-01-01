# 🛡️ Confere — Painel de Monitoramento e Detecção de EPIs

Sistema autônomo embarcado de monitoramento em tempo real, auditoria e gestão de Equipamentos de Proteção Individual (**EPIs**) — com detecção simultânea de **Capacete** e **Colete Refletivo** —, fiscalização dinâmica de **Área de Risco**, **HUD vetorial em CSS ao vivo**, **visualização espacial 3D ao vivo** por homografia (Three.js offline), **Assistente de IA Local (LLM) com *Function Calling*** integrado ao banco de dados, **telemetria de hardware em tempo real**, **exportação offline de relatórios em CSV e PDF** (com renderização *offscreen* de gráficos) e **controle autenticado de pausa/retomada da câmera e da inferência**. Desenvolvido sob a identidade visual **Confere** para a placa **Arduino UNO Q** através do ecossistema **Arduino App Lab**, combinando visão computacional acelerada em C++ via **YOLOv11s sobre Tencent NCNN** (SIMD ARM NEON / OpenMP), inferência generativa local via **Qwen 3.5 (0.8B Q4_0) sobre `llama.cpp`**, backend modular orientado a objetos em **Python** com **Injeção de Dependências** (`main.py` como *Composition Root*, FastAPI / Socket.IO via `WebUI`) e uma interface web Single Page Application (**SPA**) 100% offline em Vanilla JavaScript e CSS modulares.

---

## 📋 Sumário

- [Visão Geral](#-visão-geral)
- [Principais Funcionalidades](#-principais-funcionalidades)
- [Hardware e Plataforma Embarcada](#-hardware-e-plataforma-embarcada)
- [Estrutura Completa de Diretórios](#-estrutura-completa-de-diretórios)
- [Engenharia e Arquitetura do Pipeline](#-engenharia-e-arquitetura-do-pipeline)
  - [1. Fluxo de Processamento de Dados](#1-fluxo-de-processamento-de-dados)
  - [2. Orquestrador Central e Injeção de Dependências (`main.py`)](#2-orquestrador-central-e-injeção-de-dependências-mainpy)
  - [3. Controle de Câmera e Pausa (`visao/camera/controle_camera.py`)](#3-controle-de-câmera-e-pausa-visaocameracontrole_camerapy)
  - [4. Motor de Inferência YOLOv11s em NCNN (`visao/camera/wrapper_yolo.py`)](#4-motor-de-inferência-yolov11s-em-ncnn-visaocamerawrapper_yolopy)
  - [5. Pipeline Concorrente, Associação Anatômica e Tracking (`visao/camera/detector.py`)](#5-pipeline-concorrente-associação-anatômica-e-tracking-visaocameradetectorpy)
  - [6. Homografia e Projeção 3D (`visao/homografia.py`)](#6-homografia-e-projeção-3d-visaohomografiapy)
  - [7. Autenticação e Segurança Criptográfica (`web/seguranca.py` & `config.py`)](#7-autenticação-e-segurança-criptográfica-websegurancapy--configpy)
  - [8. Servidor de Aplicação e Barramento em Tempo Real (`web/servidor.py`)](#8-servidor-de-aplicação-e-barramento-em-tempo-real-webservidorpy)
  - [9. Persistência, Retenção Híbrida e Agregação de Ocorrências (`sistema/banco.py`)](#9-persistência-retenção-híbrida-e-agregação-de-ocorrências-sistemabancopy)
  - [10. Assistente LLM Local e Function Calling (`sistema/llm/chat_llm.py` & `sistema/llm/tools_llm.py`)](#10-assistente-llm-local-e-function-calling-sistemallmchat_llmpy--sistemallmtools_llmpy)
  - [11. Telemetria de Hardware e Monitoramento USB (`sistema/telemetria.py` & `sistema/pendrive.py`)](#11-telemetria-de-hardware-e-monitoramento-usb-sistematelemetriapy--sistemapendrivepy)
- [Modelagem de Dados (SQLite e JSON)](#-modelagem-de-dados-sqlite-e-json)
  - [Tabela SQLite (`ocorrencias`)](#tabela-sqlite-ocorrencias)
  - [Dicionário de Dados](#dicionário-de-dados)
  - [Arquivo de Calibração 3D (`dados.json`)](#arquivo-de-calibração-3d-dadosjson)
- [Interface do Usuário (Frontend SPA — Identidade Confere)](#-interface-do-usuário-frontend-spa--identidade-confere)
  - [Fluxo de Telas e Navegação](#fluxo-de-telas-e-navegação)
  - [Componentes e Recursos Visuais](#componentes-e-recursos-visuais)
  - [Identidade Visual Confere e Sprite de Ícones SVG](#identidade-visual-confere-e-sprite-de-ícones-svg)
- [Protocolos de Comunicação e APIs](#-protocolos-de-comunicação-e-apis)
  - [Rotas HTTP REST (FastAPI)](#rotas-http-rest-fastapi)
  - [Mensageria WebSocket (`WebUI`)](#mensageria-websocket-webui)
  - [Padronização dos Logs do Sistema](#padronização-dos-logs-do-sistema)
- [Guia de Configuração e Execução](#-guia-de-configuração-e-execução)
  - [Pré-requisitos](#pré-requisitos)
  - [Configuração de Credenciais e Parâmetros](#configuração-de-credenciais-e-parâmetros)
  - [Executando no Arduino App Lab](#executando-no-arduino-app-lab)
  - [Calibrando o Espaço 3D](#calibrando-o-espaço-3d)
  - [Utilizando o Assistente de IA Local](#utilizando-o-assistente-de-ia-local)
  - [Ajustes e Calibração de Parâmetros](#ajustes-e-calibração-de-parâmetros)
- [Autoria e Créditos](#-autoria-e-créditos)

---

## 🎯 Visão Geral

O projeto **Confere** tem como missão elevar a conformidade com as normas regulamentadoras de segurança do trabalho (notadamente a **NR-6**) em canteiros de obras e plantas industriais. Através da automação inteligente por visão computacional e inteligência artificial generativa em borda, o sistema atua simultaneamente como barreira preventiva em tempo real contra acidentes e como plataforma analítica de auditoria ao fim do turno.

O sistema opera **100% no dispositivo (Edge Computing) e totalmente offline**, coordenando dois motores neurais distintos diretamente nos ~1,7 GiB de RAM útil da placa **Arduino UNO Q** — visão computacional contínua em C++ (**YOLOv11s / Tencent NCNN**) e um agente conversacional quantizado (**Qwen 3.5 0.8B Q4_0 / `llama.cpp`**) protegido por trava mútua de hardware — junto à validação geométrica de conformidade, projeção espacial 3D por homografia, persistência SQLite e interface web completa (com fontes, ícones e bibliotecas JavaScript embarcados localmente), sem qualquer dependência de nuvem ou internet.

---

## ✨ Principais Funcionalidades

- **Inferência de Visão Computacional em C++ (`YOLOv11s` + `Tencent NCNN`)**: Executa o modelo `epis_yolo11s_320.ncnn` (`~18 MB`, entrada `320×320`, classes `("person", "helmet", "vest")`, `confianca=0.62`) compilado para o motor C++ **NCNN**, aproveitando instruções vetoriais **ARM NEON** em 3 núcleos dedicados do SoC Qualcomm QRB2210 (`num_threads=3`, `lightmode=True`, `openmp_blocktime=0`). Inclui wrapper genérico reutilizável (`ModeloYoloNCNN`) com *Letterbox* proporcional, conversão `BGR ➔ RGB` e normalização em C++ (`ncnn.Mat.from_pixels` + `substract_mean_normalize`), pré-filtro vetorial rápido de âncoras vazias e **NMS multi-classe vetorizado em NumPy puro** (contornando a ausência de `cv2.dnn` no ambiente embarcado).
- **Pipeline Concorrente Assíncrono (*Latest-Frame* em 2 Threads)**: Desacopla a captura/transmissão de vídeo (`iniciar_camera` a **15 FPS**, JPEG `quality=55` em Base64 via WebSocket) da inferência neural (`iniciar_deteccao`), compartilhando o quadro mais recente (`_frame_atual`) de forma *zero-copy* sob `threading.Lock`. Garante vídeo fluido sem engasgos, zero acúmulo de atraso no buffer V4L2 e descarte automático de quadros repetidos.
- **Assistente de IA Local Offline com *Function Calling* (`Qwen 3.5 0.8B Q4_0`)**:
  - Executa localmente a ~7 tokens/s via `arduino:llm` (`llama.cpp`, `LLAMA_ARG_CTX_SIZE="1280"`, `LLAMA_ARG_THREADS="4"`, `max_tokens=512`, `temperature=0.1`), com *streaming* de tokens em tempo real via WebSocket, interrupção imediata (`stop_stream`) e janela deslizante de memória conversacional (`.with_memory(max_messages=6)`).
  - **Trava Mútua de Recursos (*Defense in Depth*)**: Bloqueado tanto no frontend quanto no backend (`ChatLLM`) enquanto a câmera estiver ativa — garantindo que o YOLO e o LLM jamais disputem largura de banda LPDDR4 ou RAM simultaneamente. Caso a câmera seja retomada em qualquer aba durante uma resposta, o stream do LLM é interrompido instantaneamente e o cliente ativo é notificado.
  - **3 Ferramentas Atômicas Zero-Argumento (`ToolsLLM`)**: Decomposição projetada especificamente para máxima precisão de chamada em modelos sub-1B quantizados: `consultar_estatisticas()` (lê KPIs reais do SQLite sem alucinação, com data/hora formatada em `pt-BR`), `baixar_pdf()` e `baixar_csv()` (disparam a exportação client-side diretamente no navegador do cliente solicitante via `room=cliente_atual`).
- **HUD de Detecção ao Vivo em CSS (`#overlay-camera`)**: Sobreposto em `%` diretamente acima da tag `<img id="video">`, renderiza em tempo real as caixas dos operários com etiqueta `#ID`, caixas tracejadas de capacete e colete validados anatomicamente e código de cores da paleta **Confere** sincronizado com o modelo 3D (**Seguro** em verde `#3fa66b`, **Alerta** em âmbar `#f2a900` para ausência parcial de EPI e **Perigo** em vermelho pulsante `#d9473f` para incursão em área de risco ou ausência simultânea de capacete e colete).
- **Arquitetura Limpa com Orquestrador Central (*Composition Root*)**: Todo o backend (19 arquivos Python organizados em `visao/camera/`, `sistema/llm/`, `sistema/` e `web/`) utiliza **Injeção de Dependências** centralizada exclusivamente em `python/main.py` — zero imports cruzados entre módulos internos, zero variáveis `global`, zero `import config` fora da `main.py` e injeção análoga de callbacks de notificação nos exportadores JavaScript do frontend.
- **Validação Anatômica Espacial**: Algoritmo geométrico com faixas configuráveis em `python/config.py` que restringe a validação do capacete à região da cabeça/testa e do colete à região do tronco/peito, associando o EPI ao operário mais próximo via distância euclidiana.
- **Demarcação Dinâmica de Área de Risco (2D *Fail-Safe*)**: Ferramenta interativa no frontend onde o operador clica e arrasta sobre a transmissão de vídeo para delimitar uma zona perigosa retangular em vermelho translúcido, operando diretamente no espaço 2D da imagem de forma independente da calibração 3D e tolerante à oclusão parcial de membros inferiores.
- **Controle Autenticado de Sessão HTTPS + WSS (`TLS` + `HttpOnly` + `Secure` Cookie + `scrypt` + Sala Criptográfica de 192 bits) e Pausa de Hardware**: Criptografa todo o tráfego local via TLS (`WebUI(use_tls=True)`, com geração automática de par X.509/chave privada em `/app/certs` excluído do versionamento) e protege o acesso ao painel, às rotas REST (`Depends(_exigir_login)` + restauração automática no F5 via `GET /verificar_login`) e a todo o barramento WebSocket (`autoConnect: false`, resolução dinâmica de protocolo `https:`/`wss:`, extração do cookie `HttpOnly` diretamente no handshake `socketio.AsyncServer`, isolamento de broadcasts em sala secreta efêmera de 192 bits `auth_<token>` e validação/renovação de sessão por comando), emitindo cookies criptográficos (`secrets.token_urlsafe(32)`, `HttpOnly`, `Secure`, `SameSite=strict`) com expiração deslizante (`30 min`) e revogação multi-aba no logout (`POST /logout`). Mantém também autenticação `scrypt` para pausar/retomar o hardware da câmera (`CameraPausavel`, com `threading.Lock`), limpeza automática do HUD ao vivo, habilitação coordenada do Assistente LLM e resiliência contra desconexão USB (`first_connection_max_retries = 2`, *Fail-Fast* no boot e *backoff* de `1 s`).
- **Visualização Espacial 3D ao Vivo (Offline)**: Cena interativa em **Three.js** (`OrbitControls`) 100% local que projeta a posição real dos operários em metros no plano $XZ$ a partir da base da caixa delimitadora (`y2`), utilizando matriz de homografia $3 \times 3$ calculada via **DLT/SVD** (`numpy`) sob `threading.Lock`. Os operários são renderizados como cápsulas (`CapsuleGeometry`) com interpolação suave, expiração em `1,5 s` e cores semânticas por estado.
- **Calibração 3D por 4 Pontos**: Lê instantaneamente o último quadro em memória (`GET /foto_calibrar`, sem disputar `/dev/video0`), permite marcar 4 pontos no plano do chão e informar largura/comprimento reais em metros, persistindo em `/app/pendrive/confere/dados.json`.
- **Rastreamento Multi-operário, Retenção Híbrida Inteligente, Cooldown e Fuso Horário BRT (`UTC-3`)**: Associa operários entre quadros por distância euclidiana ($< 120$ px), aplica cooldown de `20 s` por `#ID` para gravações no SQLite (`timeout=10.0`, protegido por `threading.RLock`), gerencia automaticamente o armazenamento em `/app/pendrive/confere/banco/` por **regra híbrida** (rotação FIFO no teto de `2.000` registros + reserva física de `100 MiB` com rastreamento incremental $O(1)$ de bytes e cota mínima garantida de `20 MiB`, impedindo a exclusão do banco caso o pendrive esteja ocupado por arquivos externos), aplica *throttle* de `5 s` para logs de falha, *rollback* físico de imagens em caso de erro de banco e gravação explícita no fuso horário de Brasília (`UTC-3`).
- **Classificação em 4 Categorias de Ocorrência (com prioridade)**: Centralizada em `Deteccao._classificar_operario()`:
  1. `Operario na area de risco`
  2. `Sem colete`
  3. `Sem capacete`
  4. `Sem capacete e colete`
  *(Operários `Operario seguro` são exibidos em verde no HUD e no 3D, incluídos no contexto `deteccoes_frame` quando coexistem com um infrator e registrados apenas no log periódico `[OK]`.)*
- **Painel Analítico (Dashboard) e Exportação Offline CSV/PDF com Gráfico *Offscreen***:
  - 4 KPIs, gráfico em rosca (**Chart.js v4.4.4**) com cores fixas por tipo de infração (`CORES_INFRACAO`) e tabela rolável `sticky`.
  - **Exportação 100% Client-Side (via botão ou comando de voz/texto no Chat LLM)**: Gera CSV (UTF-8 BOM, `;`) e PDF A4 (**jsPDF** + **AutoTable**) renderizando o gráfico em um **`<canvas>` temporário em memória (`500×500`, `responsive: false`, `animation: false`)** com destruição imediata (`grafico.destroy()`), garantindo gráficos nítidos mesmo quando solicitado fora da aba do Dashboard.
- **Identidade Visual Autoral Confere & Notificações com *Debounce***: Design industrial escuro de alto contraste com tipografia local **Hanken Grotesk** (`woff2` OFL), logotipos vetoriais dedicados (`assets/marca/`), sprite de **28 ícones SVG** e sistema padronizado de notificações *toast* com cancelamento de timers sobrepostos (`clearTimeout`) em todas as 6 telas interativas.

---

## 🖥️ Hardware e Plataforma Embarcada

| Componente | Especificação | Descrição |
| :--- | :--- | :--- |
| **Placa** | Arduino UNO Q | Plataforma computacional embarcada equipada com SoC **Qualcomm QRB2210** (Quad-core ARM Cortex-A53 @ 2.0 GHz, ARMv8.0-A NEON, ~1,7 GiB RAM útil). |
| **Ambiente de Execução** | Arduino App Lab | Orquestrador de contêineres Docker isolados (aplicação principal + serviço `llamacpp-models-runner` com auto-restart). |
| **Bricks Ativos** | `arduino:web_ui` +<br>`arduino:llm` | Servidor HTTPS (FastAPI) / WSS (Socket.IO com `use_tls=True`) e motor LLM local (`LLAMA_ARG_CTX_SIZE="1280"`, `LLAMA_ARG_THREADS="4"`) definidos em [`app.yaml`](app.yaml). |
| **Motor de Visão (NCNN)** | **Tencent NCNN** +<br>`epis_yolo11s_320.ncnn` | Rede neural **YOLOv11s** (`320×320` RGB, `~18 MB`, `confianca=0.62`, `limiar_nms=0.45`) executada em C++ nos núcleos Cortex-A53 (`num_threads=3`, `lightmode=True`, `openmp_blocktime=0`). |
| **Motor Generativo (LLM)** | **`llama.cpp`** +<br>`Qwen3.5-0.8B-Q4_0` | Modelo de linguagem local quantizado em 4 bits (~0,8B parâmetros, ~7 tokens/s, pico térmico ~70 °C), operando sob trava mútua quando a câmera está pausada. |
| **Câmera** | Câmera USB (índice `0`) | Resolução configurada em **640×480** pixels a **15 FPS** (`first_connection_max_retries=2`), gerenciada pelo wrapper thread-safe `CameraPausavel`. |
| **Armazenamento Externo** | Pendrive USB (`/app/pendrive`) | Unidade de montagem organizando os dados sob `/app/pendrive/confere/`: banco SQLite (`banco/seguranca.db`), fotos limpas (`banco/evidencias/`) e calibração 3D (`dados.json`). |

---

## 📁 Estrutura Completa de Diretórios

```text
Projeto-TCC/
├── app.yaml                                  # Configuração dos bricks arduino:web_ui e arduino:llm (CTX=1280, THREADS=4)
├── README.md                                 # Documentação técnica e arquitetural completa do projeto
├── .gitignore                                # Regras de exclusão do Git (credenciais, certificados TLS e arquivos locais)
├── python/                                   # Backend modular em Python orientado a objetos com Injeção de Dependências
│   ├── main.py                               # Orquestrador central (Composition Root) — instâncias, tools, rotas e threads
│   ├── requirements.txt                      # Dependências Python (numpy, psutil, ncnn) instaladas no contêiner
│   ├── config.py                             # Hash/salt scrypt, zonas anatômicas e CAMINHO_PENDRIVE (não versionado)
│   ├── config.example.py                     # Template de referência para criação do config.py
│   ├── modelo_yolo/                          # Pesos e grafo YOLOv11s compilados para o motor C++ Tencent NCNN
│   │   ├── epis_yolo11s_320.ncnn.param       # Topologia da rede neural (320×320, 3 classes)
│   │   └── epis_yolo11s_320.ncnn.bin         # Pesos binários (~18 MB)
│   ├── visao/                                # Pacote de visão computacional e geometria projetiva
│   │   ├── __init__.py
│   │   ├── homografia.py                     # Classe Homografia thread-safe (DLT/SVD, pixel→metro e confere/dados.json)
│   │   └── camera/                           # Subpacote dedicado ao pipeline de captura e detecção de vídeo
│   │       ├── __init__.py
│   │       ├── controle_camera.py            # Classe CameraPausavel thread-safe (Duck Typing + Lock + estado de pausa)
│   │       ├── wrapper_yolo.py               # Classe genérica ModeloYoloNCNN (Letterbox, Mat C++, pré-filtro e NMS NumPy)
│   │       └── detector.py                   # Classe Deteccao (threads de stream e IA, zonas anatômicas, tracking e 3D)
│   ├── web/                                  # Pacote de comunicação web e autenticação criptográfica
│   │   ├── __init__.py
│   │   ├── seguranca.py                      # Classe Seguranca thread-safe (RLock, scrypt, Name Mangling e sessões TTL)
│   │   └── servidor.py                       # Classe Servidor (WebUI TLS/HTTPS+WSS, HttpOnly+Secure, sala 192 bits e Lock)
│   └── sistema/                              # Pacote de persistência, telemetria física e inteligência generativa
│       ├── __init__.py
│       ├── banco.py                          # Classe Banco thread-safe (RLock, SQLite UTC-3, retenção híbrida e JPEGs)
│       ├── pendrive.py                       # Utilitário puro de verificação de montagem USB (os.path.ismount)
│       ├── telemetria.py                     # Classe Telemetria (CPU, temperatura via sysfs, RAM e espaço do pendrive)
│       └── llm/                              # Subpacote do Assistente de IA Local e Function Calling
│           ├── __init__.py
│           ├── chat_llm.py                   # Classe ChatLLM (trava de câmera, Lock não-bloqueante, stream e memória)
│           └── tools_llm.py                  # Classe ToolsLLM (3 tools atômicas zero-arg: estatísticas, PDF e CSV)
└── assets/                                   # Frontend da Interface Web Confere (SPA 100% offline)
    ├── index.html                            # Marcação da tela de bloqueio + 6 seções, palco em 3 camadas e 4 modais
    ├── icones.svg                            # Sprite com 28 ícones vetoriais SVG reutilizáveis
    ├── marca/                                # Ativos vetoriais oficiais da identidade visual Confere
    │   ├── confere-horizontal.svg            # Logotipo horizontal completo (tela de bloqueio)
    │   ├── confere-icone.svg                 # Ícone da marca / favicon
    │   └── confere-simbolo.svg               # Símbolo compacto (topo da barra lateral)
    ├── css/                                  # Folhas de estilo modulares com CSS Cascade Layers (@layer global, telas)
    │   ├── style.css                         # Orquestrador (@layer/@import), paleta Confere (:root), fonte e sidebar
    │   ├── telemetria_placa.css              # Popover flutuante de telemetria, moldura animada e responsividade
    │   ├── tela_bloqueio.css                 # Layout e animações da tela de autenticação Confere
    │   ├── tela_camera.css                   # Stream <img>, HUD CSS ao vivo (#overlay-camera), canvas de risco e logs
    │   ├── tela_dashboard.css                # Cards de KPI, gráfico, tabela sticky, modal de exportação e toast
    │   ├── tela_galeria.css                  # Grade de evidências, modal ampliado, barras de confiança e exclusão
    │   ├── tela_3d.css                       # Janela do ambiente 3D interativo e legenda de conformidade
    │   ├── calibrar_3d.css                   # Palco de marcação dos 4 pontos e formulário de dimensões reais
    │   └── tela_chat_llm.css                 # Palco do Assistente IA, balões ímpar/par, animação de espera e barra fixa
    ├── js/                                   # Módulos ES6 organizados por responsabilidade e tela
    │   ├── app.js                            # Roteador central (7 telas), restauração de sessão (/verificar_login) e on_connect
    │   ├── core/
    │   │   └── conexao_ui.js                 # Instância compartilhada do cliente WebUI (Socket.IO com autoConnect: false)
    │   ├── componentes/
    │   │   └── telemetria_placa.js           # Polling sob demanda (1 s via hover) e renderização da telemetria
    │   ├── telas/
    │   │   ├── tela_bloqueio.js              # Login (POST /login + ui.connect), submissão de senha e toast com debounce
    │   │   ├── galeria/
    │   │   │   ├── tela_galeria.js           # Grade de fotos, modal de inspeção, barras de confiança e exclusão
    │   │   │   └── overlay_deteccoes.js      # Overlay interativo em % sobre evidências salvas no pendrive
    │   │   ├── camera/
    │   │   │   ├── tela_camera.js            # Stream WS, HUD CSS, logs, pausa, bloqueio (logout + ui.disconnect) e menu
    │   │   │   └── tela_canvas.js            # Desenho interativo e sincronização do retângulo 2D de área de risco
    │   │   ├── 3d/
    │   │   │   ├── tela_3d.js                # Cena Three.js offline, OrbitControls e cápsulas 3D dos operários
    │   │   │   └── calibrar_3d.js            # Snapshot de referência, marcação dos 4 pontos e envio da calibração
    │   │   ├── dashboard/
    │   │   │   ├── tela_dashboard.js         # Carregamento de KPIs, gráfico Chart.js, tabela e modal de exportação
    │   │   │   ├── exportar_csv.js           # Geração pura client-side de CSV (UTF-8 BOM, ';') com callback de aviso
    │   │   │   └── exportar_pdf.js           # Geração client-side de PDF (jsPDF + AutoTable + gráfico offscreen 500×500)
    │   │   └── chat_llm/
    │   │       ├── llm.js                    # Interface do chat, trava sincronizada com câmera, auto-scroll e comandos
    │   │       └── tools_llm.js              # Listeners WS das tools (fetch sob demanda + disparo de PDF/CSV no browser)
    │   └── utils/
    │       ├── cores.js                      # Constantes da paleta Confere (CORES e CORES_INFRACAO) para JS/3D/Chart/PDF
    │       ├── formatarCoord.js              # Formatação de coordenadas numéricas (1 casa decimal)
    │       └── formatarDataHora.js           # Conversão de timestamps ISO 8601 (UTC-3) para formato brasileiro (pt-BR)
    └── libs/                                 # Dependências e fontes de terceiros embarcadas localmente (100% offline)
        ├── arduino.js                        # Cliente WebUI (protocolo dinâmico HTTPS/WSS + connect() e disconnect())
        ├── chart.umd.min.js                  # Chart.js v4.4.4 para gráficos analíticos e renderização offscreen
        ├── socket.io.min.js                  # Cliente Socket.IO v4.8.1
        ├── fontes/                           # Tipografia oficial Hanken Grotesk (pesos 400, 500, 600, 700 em WOFF2 + OFL)
        │   ├── hanken-grotesk-400.woff2
        │   ├── hanken-grotesk-500.woff2
        │   ├── hanken-grotesk-600.woff2
        │   ├── hanken-grotesk-700.woff2
        │   └── LICENSE.txt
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
        ┌────────────────────────────────────┴─────────────────────────────────────┐
        ▼ (MODO 1: MONITORAMENTO ATIVO — retornar_estado_pausa() == False)         ▼ (MODO 2: AUDITORIA IA — retornar_estado_pausa() == True)
[ Câmera USB (640×480 @ 15 FPS) ]                                        [ ChatLLM (sistema/llm/chat_llm.py) ]
        │                                                                  ├── Valida trava: estado_pausa_camera() == True
        ▼                                                                  ├── threading.Lock não-bloqueante + _cliente_atual
[ CameraPausavel (controle_camera.py) ]                                    └── LargeLanguageModel (Qwen3.5-0.8B-Q4_0, ctx=1280, mem=6)
        │                                                                          │
        ├──► Thread 1 (iniciar_camera):                                            ├──► Tool: consultar_estatisticas()
        │      ├── Atualiza _frame_atual sob _lock                                 │      └── Banco.calcular_dados_dashboard() ➔ KPIs pt-BR
        │      ├── GET /foto_calibrar ➔ Homografia (SVD ➔ confere/dados.json)      │
        │      └── JPEG (q=55) Base64 ➔ WS (_SALA_AUTENTICADOS): frame_camera      ├──► Tool: baixar_pdf() / baixar_csv()
        │                                                                          │      └── Servidor (room=_cliente_atual) ➔ tools_llm.js
        └──► Thread 2 (iniciar_deteccao — Latest-Frame):                           │            └── fetch('/dashboard_dados') + Chart Offscreen
               ├── Snapshot atômico de _frame_atual sob _lock                      │
               ▼                                                                   └──► Streaming de tokens ➔ WS: resposta (room=cliente)
       [ ModeloYoloNCNN.inferir (wrapper_yolo.py) ]
         ├── Letterbox 640×480 ➔ 320×240 + pad 40px + ncnn.Mat C++ (BGR➔RGB)
         ├── NCNN C++ (epis_yolo11s_320, 3 threads, lightmode, blocktime=0)
         └── out0 (7, 2100) ➔ Pré-filtro (>=0.62) + Reversão Letterbox + NMS NumPy
               │
               ▼ specs_frame {"person": [...], "helmet": [...], "vest": [...]}
       [ Deteccao._operario_detectado ➔ _organizar_dado ]
         ├── Validação Anatômica (CABECA / TRONCO) + Área de Risco 2D (box_risco)
         ├── 1. _analisar_seguranca ──► WS (_SALA_AUTENTICADOS): log_deteccao (> 5 s)
         ├── 2. _rastrear_operarios (< 120 px | cooldown > 20 s)
         │        └── _filtrar_salvamento (JPEG q=85) ➔ Banco (RLock, Retenção Híbrida, UTC-3)
         ├── 3. _enviar_dados_3d ─────► Homografia.pixel_para_metro ➔ WS: operarios_3d
         └── 4. _montar_dados_frame ──► WS (_SALA_AUTENTICADOS): caixas_inferencia
```

---

### 2. Orquestrador Central e Injeção de Dependências (`main.py`)

O módulo [`python/main.py`](python/main.py) é o **único arquivo de todo o backend** que realiza imports de outros módulos internos do projeto, atuando como **Raiz de Composição (*Composition Root*)**:

- **Inicialização em Duas Fases do `Servidor`**: `Servidor()` é instanciado primeiro para expor seus métodos emissores (`enviar_log`, `enviar_operarios_3d`, `obter_area_risco`, `enviar_frame_camera`, `enviar_caixas`, `enviar_resposta_llm`, `criar_novo_campo_llm`, `enviar_estado_inferencia`, `enviar_erro_llm`, `baixar_pdf` e `baixar_csv`), injetados como callbacks puros nos serviços de domínio. Ao final, `servidor.conectar_rotas(...)` registra todos os WebSockets e endpoints HTTP.
- **Política *Fail-Fast* no Boot**: Falhas críticas na câmera (`CameraError`) ou no carregamento dos binários NCNN (`RuntimeError`) encerram o contêiner imediatamente com `sys.exit(1)`.
- **Composição do Agente LLM + Tools**: Instancia `ToolsLLM` injetando `banco.calcular_dados_dashboard`, `servidor.baixar_pdf` e `servidor.baixar_csv`, configura `LargeLanguageModel` com `max_tokens=512`, `temperature=0.1` e `.with_memory(max_messages=6)`, e injeta `camera_deteccao.retornar_estado_pausa` em `ChatLLM`.

```python
# Trecho resumido da composição em python/main.py
tools_llm = ToolsLLM(
    pegar_kpis=banco.calcular_dados_dashboard,
    baixar_pdf=servidor.baixar_pdf,
    baixar_csv=servidor.baixar_csv
)
lista_tools = tools_llm.criar_tools()

llm = LargeLanguageModel(
    max_tokens=512,
    system_prompt=PROMPT_BASE,
    temperature=0.1,
    tools=lista_tools
).with_memory(max_messages=6)

chat_llm = ChatLLM(
    llm=llm,
    enviar_resposta=servidor.enviar_resposta_llm,
    novo_campo=servidor.criar_novo_campo_llm,
    estado_pausa_camera=camera_deteccao.retornar_estado_pausa,
    enviar_estado_inferencia=servidor.enviar_estado_inferencia,
    erro_llm=servidor.enviar_erro_llm
)
```

---

### 3. Controle de Câmera e Pausa (`visao/camera/controle_camera.py`)

O módulo [`python/visao/camera/controle_camera.py`](python/visao/camera/controle_camera.py) define a classe `CameraPausavel` desacoplada de bibliotecas de hardware (*Duck Typing*):

- **Limitação de Retentativas (`main.py`)**: `camera.first_connection_max_retries = 2` reduz o tempo de bloqueio caso a câmera USB esteja desconectada.
- **Sincronização Thread-Safe e Consulta de Estado**:
  - **`capture()`**: Quando `_pausada` é `True`, executa `time.sleep(0.3)` (evitando *busy-wait*) e retorna `None`. Quando ativa, adquire `self._lock`, revalida `_pausada` e captura o quadro BGR.
  - **`alternar_pausa() -> bool | None`**: Sob `self._lock`, alterna entre `stop()` e `start()` no periférico físico, retornando o novo estado booleano (ou `None` em caso de falha de hardware).
  - **`retornar_estado_pausa() -> bool`**: Getter limpo injetado em `ChatLLM` para validar a trava mútua entre visão computacional e LLM sem acoplar as duas classes.

---

### 4. Motor de Inferência YOLOv11s em NCNN (`visao/camera/wrapper_yolo.py`)

O módulo [`python/visao/camera/wrapper_yolo.py`](python/visao/camera/wrapper_yolo.py) implementa a classe genérica `ModeloYoloNCNN`, compatível com qualquer modelo YOLOv11 exportado para NCNN via parametrização de `classes` e `tamanho_entrada`:

- **Otimizações para ARM Cortex-A53 (QRB2210)**:
  - Carrega `python/modelo_yolo/epis_yolo11s_320.ncnn.{param,bin}` (`~18 MB`, classes `("person", "helmet", "vest")`, `confianca=0.62`, `limiar_nms=0.45`).
  - **`num_threads = 3`**: Dedica 3 núcleos ao paralelismo OpenMP/NEON, preservando 1 núcleo para captura V4L2, JPEG e WebUI.
  - **`lightmode = True` & `openmp_blocktime = 0`**: Recicla *blobs* intermediários em RAM e elimina o *spin-wait* pós-inferência, reduzindo a temperatura operacional em ~2 °C.
- **Pré-processamento Híbrido OpenCV + C++ NCNN (`_preprocessar`)**:
  - Aplica *Letterbox* proporcional `640×480 ➔ 320×240` com bordas simétricas de `40 px` em cinza neutro `(114, 114, 114)`.
  - Executa conversão `BGR ➔ RGB`, transposição `HWC ➔ CHW` (`3×320×320`) e normalização `[0.0, 1.0]` diretamente em C++ nativo via `ncnn.Mat.from_pixels(..., PIXEL_BGR2RGB)` e `substract_mean_normalize`.
- **Pré-filtro Global, Decodificação e NMS em NumPy (`inferir` & `_nms_numpy`)**:
  - Extrai `"out0"` com *shape* `(7, 2100)` (transposto para `(2100, 7)`) usando `.copy()` seguro fora do contexto do extrator C++.
  - Aplica pré-filtro vetorial rápido (`np.max(scores_classes, axis=1) >= self._confianca`), descartando instantaneamente as ~2.090 âncoras vazias antes da matemática geométrica.
  - Converte `[cx, cy, w, h]` (na escala `[0..320]`) para `[x1, y1, x2, y2]` revertendo *padding* e escala do *Letterbox*, aplica `np.clip` às dimensões reais (`640×480`) e executa `_nms_numpy` separadamente por classe.

---

### 5. Pipeline Concorrente, Associação Anatômica e Tracking (`visao/camera/detector.py`)

O módulo [`python/visao/camera/detector.py`](python/visao/camera/detector.py) implementa a classe `Deteccao` e a dataclass `Operario`:

- **Arquitetura *Latest-Frame* (2 Threads)**:
  - **`iniciar_camera()`**: Captura quadros a 15 FPS, atualiza `self._frame_atual` sob `self._lock` e transmite JPEG `quality=55` em Base64 (`frame_camera`), com *backoff* de `1 s` fora do lock em caso de falha USB.
  - **`iniciar_deteccao()`**: Lê snapshot atômico de `self._frame_atual` sob `self._lock`, ignora quadros repetidos (`frame is ultimo_frame_processado`), executa `ModeloYoloNCNN.inferir(frame)` e emite `caixas_inferencia`.
- **Regras Geométricas de Associação de EPIs**:
  - Restringe **Capacete (`helmet`)** à faixa vertical `CABECA = (-0.15, 0.35)` com ponto alvo `TESTA_OPERARIO = 0.10`, e **Colete (`vest`)** à faixa `TRONCO = (0.36, 0.80)` com ponto alvo `PEITO = 0.55`, atribuindo cada EPI ao operário compatível de menor distância euclidiana:

$$
d = \sqrt{(x_{\text{EPI}} - x_{\text{operario}})^2 + (y_{\text{EPI}} - y_{\text{alvo}})^2}
$$

- **Área de Risco, Tracking, Persistência Sob Demanda e 3D**:
  - Consulta a referência atômica única `box_risco` (`obter_area_risco() -> list | None`) e valida incursão do centroide do operário quando ativa, emite logs com *throttle* de `5 s`, rastreia IDs entre quadros ($< 120$ px, expurgo após `20 s`), comprime JPEG limpo (`quality=85`) apenas quando há infração elegível para salvamento (`cooldown > 20 s` por `#ID`) e projeta os pés `((x1 + x2) / 2, y2)` em metros para a cena 3D.

---

### 6. Homografia e Projeção 3D (`visao/homografia.py`)

O módulo [`python/visao/homografia.py`](python/visao/homografia.py) encapsula na classe `Homografia` a transformação projetiva 2D (pixels) $\rightarrow$ plano $XZ$ (metros) via **DLT/SVD** (`np.linalg.svd`) em `float64`:

- Mapeia os 4 pontos clicados na imagem para $((0, 0),\; (\text{largura}, 0),\; (\text{largura}, \text{comprimento}),\; (0, \text{comprimento}))$.
- Sincroniza leituras (`pixel_para_metro`, `obter_calibracao`) e atualizações de estado em memória (`_matriz_atual`, `_largura_atual`, `_comprimento_atual`, `_pontos_foto_atual`) sob `threading.Lock` (desacoplado da escrita em disco para não bloquear a thread de inferência) e persiste os parâmetros em `/app/pendrive/confere/dados.json` (criando `/app/pendrive/confere` apenas após confirmar a montagem USB).

---

### 7. Autenticação e Segurança Criptográfica (`web/seguranca.py` & `config.py`)

O módulo [`python/web/seguranca.py`](python/web/seguranca.py) protege o login do sistema, a alternância de pausa da câmera e o ciclo de vida das sessões HTTP e WebSocket em memória (100% Python puro, desacoplado do FastAPI e do Socket.IO):

- **Derivação `scrypt` e Tempo Constante**: Armazena `salt_salvo` e `hash_salvo` privados via *Name Mangling* (`__salt_salvo`, `__hash_salvo`), rejeita entradas não textuais e valida tentativas com `hashlib.scrypt(..., n=16384, r=8, p=1)` + `secrets.compare_digest` (executado fora de lock para não serializar trabalho intensivo de CPU).
- **Gestão Thread-Safe de Sessões com TTL Deslizante (`threading.RLock`)**: Protege o dicionário privado `self.__sessoes_ativas: dict[str, float]` (`_TEMPO_EXPIRAR = 1800` s / 30 minutos) com um lock reentrante (`RLock`), permitindo chamadas aninhadas seguras (`validar_sessao` $\rightarrow$ `encerrar_sessao`) sob alta concorrência de requisições paralelas. `criar_sessao()` purga tokens vencidos (`_limpar_expiradas()`) e gera tokens criptográficos de 256 bits (`secrets.token_urlsafe(32)`); `validar_sessao(token)` verifica validade e renova automaticamente a janela de 30 minutos a cada interação HTTP ou WebSocket; `encerrar_sessao(token)` invalida o token imediatamente no logout.

---

### 8. Servidor de Aplicação e Barramento em Tempo Real (`web/servidor.py`)

O módulo [`python/web/servidor.py`](python/web/servidor.py) centraliza o brick `WebUI(use_tls=True)` (FastAPI sobre HTTPS + Socket.IO sobre WSS):

- **Criptografia de Transporte TLS e Cookie `HttpOnly` + `Secure` (`Depends`)**: Ativa TLS nativo no servidor Uvicorn (`use_tls=True`, gerando par certificado/chave privada autoassinados localmente via `TLSCertificateManager`, com `/certs` protegido em [`.gitignore`](.gitignore)). Expõe `POST /login` (que grava o cookie `token_sessao` com `httponly=True`, `samesite="strict"` e `secure=True`, impedindo transmissão em texto claro), `GET /verificar_login` (que permite à SPA restaurar automaticamente sessões válidas ao recarregar a página com F5) e `POST /logout` (que invalida a sessão em `Seguranca`, remove o cookie no navegador e desconecta proativamente os WebSockets de todas as abas vinculadas àquele token), protegendo todas as rotas REST de dados, imagens, telemetria e exclusão com `dependencies=[Depends(self._exigir_login)]`.
- **Blindagem Completa do WebSocket Seguro (`WSS`, LGPD & Sala Secreta de 192 bits)**:
  - **Conexão Sob Demanda e Protocolo Dinâmico (`autoConnect: false`)**: O cliente Socket.IO resolve dinamicamente `${window.location.protocol}//${window.location.host}` em [`assets/libs/arduino.js`](assets/libs/arduino.js) para operar sobre TLS (`https:` / `wss:`) sem bloqueio de *Mixed Content*, permanecendo totalmente desconectado na tela de bloqueio, abrindo o túnel (`ui.connect()`) apenas após autenticação HTTPS válida e encerrando-o (`ui.disconnect()`) no bloqueio.
  - **Validação no Handshake e Sala Criptográfica Efêmera**: Em `_ao_conectar`, o servidor extrai o cookie `HttpOnly` `token_sessao` diretamente do ambiente ASGI do `socketio.AsyncServer` (`self._ui.app.sio.get_environ(sid)` via `SimpleCookie`), derrubando conexões não autorizadas (`disconnect(sid)`) ou inscrevendo o `sid` na sala secreta `self._SALA_AUTENTICADOS = f"auth_{secrets.token_urlsafe(24)}"` (192 bits de entropia por boot, impedindo inscrição forjada via `enter_room` e garantindo serialização única dos frames apenas para clientes autenticados).
  - **Proteção por Comando e Concorrência Sem Deadlock (`_lock_ws`)**: Todos os eventos recebidos passam pelo envelope `_registrar_websocket_protegido` (`_conexao_valida`), que revalida/renova o TTL de 30 minutos em `Seguranca` sob `self._lock_ws` (mantendo chamadas bloqueantes de rede fora da seção crítica para eliminar deadlocks com `_ao_desconectar`). O estado da área de risco é mantido como referência interna única `self._box_risco` (`list | None`), exposta por `obter_area_risco()`.
- **Coordenação Câmera $\leftrightarrow$ LLM**: Em `_alternar_pausa`, ao validar a senha e alterar o estado físico da câmera, aciona imediatamente `self._chat_llm.interromper_inferencia()`, garantindo parada limpa de qualquer geração em curso antes que o YOLO volte a operar.
- **Isolamento Multi-Cliente (`room=cliente` vs `room=_SALA_AUTENTICADOS`)**: Broadcasts operacionais (`frame_camera`, `caixas_inferencia`, `operarios_3d`, `log_deteccao`, `estado_camera_aprovado`, `estado_camera` e `estado_inferencia`) trafegam exclusivamente na sala `_SALA_AUTENTICADOS`, enquanto respostas de sincronização e controle (`box_risco`, `calibracao_3d`, `estado_camera_negada`, `estado_camera_erro`, `dados_salvos`), todo o streaming do Assistente LLM (`criar_novo_campo`, `resposta`, `erro`) e os downloads das tools (`baixar_pdf` e `baixar_csv`, via `self._chat_llm.cliente_atual()`) são entregues apenas à aba solicitante (`room=cliente`).

---

### 9. Persistência, Retenção Híbrida e Agregação de Ocorrências (`sistema/banco.py`)

O módulo [`python/sistema/banco.py`](python/sistema/banco.py) gerencia o diretório dedicado `/app/pendrive/confere/banco/`, contendo o SQLite (`seguranca.db`, com `timeout=10.0`) e as fotos limpas (`evidencias/`):

- **Sincronização Reentrante (`threading.RLock`) e Fuso Horário BRT (`UTC-3`)**: Protege todas as operações públicas de leitura, escrita, rotação e exclusão sob `self._lock = threading.RLock()` (evitando `database is locked` e permitindo chamadas internas reentrantes como `salvar_ocorrencias` $\rightarrow$ `_liberar_memoria` $\rightarrow$ `excluir_ocorrencias`). Define `self._FUSO_BR = timezone(timedelta(hours=-3))` e grava `datetime.now(self._FUSO_BR).strftime("%Y-%m-%dT%H:%M:%S")`, garantindo horários locais independentes do fuso UTC do contêiner Docker.
- **Política Híbrida de Retenção e Proteção contra Arquivos Externos**:
  1. **Teto de Registros (`_MAX_REGISTROS = 2000`)**: Antes de cada gravação, verifica `_contar_ocorrencias()` (`SELECT COUNT(*)`) e rotaciona lotes FIFO de `_LOTE_REMOCAO = 10` registros antigos, preservando a RAM da UNO Q e a fluidez do Dashboard/Galeria/PDF.
  2. **Reserva Física (`_LIMITE_LIVRE_BYTES = 100 MiB`) com Rastreamento Incremental $O(1)$ (`_bytes_ocupados`) e Cota Mínima (`_COTA_MINIMA_BYTES = 20 MiB`)**: Mapeia recursivamente o tamanho de `confere/banco` uma única vez por montagem via `os.scandir` (`_calcular_tamanho_pasta`) e atualiza `_bytes_ocupados` em $O(1)$ a cada gravação, *rollback* ou exclusão. Caso o espaço livre do pendrive caia abaixo de `100 MiB`, compara o déficit (`falta_liberar`) com os bytes cedíveis acima da cota mínima (`max(0, _bytes_ocupados - 20 MiB)`): se o déficit for maior (pendrive lotado por arquivos externos ao sistema), **recusa a limpeza destrutiva** preservando as ocorrências salvas e alerta o operador; caso contrário, rotaciona até `_LIMITE_TENTATIVAS = 150` lotes até restabelecer os `100 MiB` livres.
- **Gravação Transacional, Sanitização e Throttle**: Aplica *throttle* de `5 s` nos avisos de falha de pendrive/banco/arquivo/armazenamento, executa *rollback* removendo o JPEG (e revertendo `len(frame)` em `_bytes_ocupados`) caso o `INSERT` falhe, protege leitura/exclusão com `os.path.basename` e agrega indicadores em `calcular_dados_dashboard()`.

---

### 10. Assistente LLM Local e Function Calling (`sistema/llm/chat_llm.py` & `sistema/llm/tools_llm.py`)

O subsistema [`python/sistema/llm/`](python/sistema/llm/) implementa um agente técnico local operando sobre o modelo **Qwen 3.5 (0.8B Q4_0)** executado no contêiner C++ `llamacpp-models-runner`:

- **Gerenciamento de Estado e Concorrência (`ChatLLM` em [`chat_llm.py`](python/sistema/llm/chat_llm.py))**:
  - **Trava de Hardware**: Verifica `self._estado_camera()` antes de iniciar qualquer inferência (recusando com toast de erro caso a câmera esteja ativa) e novamente ao término do gerador `chat_stream`, notificando o usuário caso o stream tenha sido abortado pela reativação da câmera.
  - **Exclusão Mútua Atômica Não-Bloqueante (`threading.Lock`) e Dono da Sessão**: Utiliza `self._lock.acquire(blocking=False)` para garantir atomicidade no nível do sistema operacional (rejeitando imediatamente requisições simultâneas sem fila nem condições de corrida *Check-Then-Act*), sincroniza o estado ocupado/livre com o frontend via evento *push* `estado_inferencia` (`True` no início e `False` após `self._lock.release()` no `finally`) e registra `self._cliente_atual = cliente` exclusivamente durante a execução ativa.
  - **Comandos de Sessão (`executar_comando`)**: Suporta `parar` (`stop_stream()`) e `limpar` (`stop_stream()` + `clear_memory()`).
- **Engenharia de Ferramentas Atômicas para Modelos Sub-1B (`ToolsLLM` em [`tools_llm.py`](python/sistema/llm/tools_llm.py))**:
  - Para maximizar o determinismo de *Function Calling* em um modelo de 0.8B quantizado em 4 bits (`temperature=0.1`), todas as ferramentas possuem **assinatura zero-argumento (`() -> str`)** e domínios semânticos disjuntos:
    1. **`consultar_estatisticas() -> str`**: Consulta `Banco.calcular_dados_dashboard()`, descarta a lista bruta de eventos para preservar a janela de `1280` tokens e retorna um resumo enxuto com total de registros, contagem exata por tipo, distribuição percentual e data/hora do último evento convertida para `dd/mm/aaaa às HH:MM:SS`.
    2. **`baixar_pdf() -> str`**: Aciona `Servidor.baixar_pdf` (`room=cliente_atual`) para gerar e baixar o relatório PDF completo com gráfico no navegador do solicitante.
    3. **`baixar_csv() -> str`**: Aciona `Servidor.baixar_csv` (`room=cliente_atual`) para gerar e baixar a planilha CSV completa no navegador do solicitante.

---

### 11. Telemetria de Hardware e Monitoramento USB (`sistema/telemetria.py` & `sistema/pendrive.py`)

- **[`python/sistema/pendrive.py`](python/sistema/pendrive.py)**: Função pura `verificar_pendrive(caminho_pendrive: str) -> bool` (`os.path.ismount`).
- **[`python/sistema/telemetria.py`](python/sistema/telemetria.py)**: Mapeia dinamicamente os sensores térmicos `("cpuss0-thermal", "cpuss1-thermal")` via `sysfs` (`< 2 ms` por leitura) e reporta CPU %, Temperatura °C, RAM usada/total (GiB) e estado/capacidade do pendrive USB em `GET /telemetria_placa`.

---

## 🗄️ Modelagem de Dados (SQLite e JSON)

### Tabela SQLite (`ocorrencias`)

O banco de dados reside em `/app/pendrive/confere/banco/seguranca.db` (com evidências fotográficas em `/app/pendrive/confere/banco/evidencias/`) e contém a tabela `ocorrencias`:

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
| `timestamp` | `TEXT` | Não | Data e hora local (`UTC-3` / Brasília) no padrão ISO 8601 (`YYYY-MM-DDTHH:MM:SS`). |
| `tipo_infracao` | `TEXT` | Não | Classificação da ocorrência (`Operario na area de risco`, `Sem colete`, `Sem capacete` ou `Sem capacete e colete`). |
| `posicao_x` | `REAL` | Sim | Coordenada horizontal do centroide do operário em pixels: $(x_1 + x_2) / 2$. |
| `posicao_y` | `REAL` | Sim | Coordenada vertical do centroide do operário em pixels: $(y_1 + y_2) / 2$. |
| `conf_pessoa` | `REAL` | Sim | Pontuação de confiança da detecção da pessoa ($0.00$ a $1.00$). |
| `conf_capacete` | `REAL` | Sim | Pontuação de confiança da detecção do capacete atribuído ($0.00$ a $1.00$, ou `NULL`). |
| `conf_colete` | `REAL` | Sim | Pontuação de confiança da detecção do colete atribuído ($0.00$ a $1.00$, ou `NULL`). |
| `deteccoes_frame` | `TEXT` | Sim | Lista serializada em JSON contendo todas as pessoas e EPIs detectados no mesmo frame (desserializada como array pela API, com fallback `[]`). |
| `caminho_foto` | `TEXT` | Sim | Caminho absoluto do arquivo JPEG salvo no pendrive (retornado pela API apenas como nome do arquivo via `os.path.basename`). |

### Arquivo de Calibração 3D (`dados.json`)

Persistido em `/app/pendrive/confere/dados.json` pela classe `Homografia`:

```json
{
  "pontos_foto": [[210, 215], [510, 210], [600, 405], [120, 410]],
  "largura": 4.0,
  "comprimento": 3.0
}
```

---

## 💻 Interface do Usuário (Frontend SPA — Identidade Confere)

A interface web foi projetada sob a identidade visual **Confere** como uma Single Page Application industrial, responsiva e 100% offline, estruturada em ES6 Modules (`core/`, `componentes/`, `telas/` e `utils/`) e CSS modular orquestrado por **CSS Cascade Layers** (`@layer global, telas` em [`assets/css/style.css`](assets/css/style.css)).

### Fluxo de Telas e Navegação

```text
                         ┌───────────────────────────┐
                         │      Tela de Bloqueio     │
                         │     (#tela-bloqueio)      │
                         └─────────────┬─────────────┘
                                       │ POST /login (ou GET /verificar_login no F5) + ui.connect()
                                       ▼
  ┌───────────────────────────────────────────────────────────────────────────────────┐
  │                    Barra Lateral Persistente (#barra-lateral)                     │
  │ [Câmera] [Dashboard] [Galeria] [Modelo 3D] [Chat IA] │ [Telemetria] │ [Bloquear]  │
  └───┬──────────┬──────────┬──────────┬──────────┬──────┴──────┬───────┴──────┬──────┘
      │          │          │          │          │             │ Hover        └──► POST /logout + ui.disconnect() + #tela-bloqueio
      ▼          ▼          ▼          ▼          ▼             ▼
┌───────────┐┌────────┐┌────────┐┌────────┐┌───────────┐ ┌──────────────────┐
│  Câmera   ││ Painel ││Galeria ││ Modelo ││Assistente │ │    Popover de    │
│ + HUD CSS ││Analít. ││  de    ││   3D   ││ IA Local  │ │    Telemetria    │
│(#video-   ││(#dash- ││Infraç. ││(#tela- ││(#chat-llm)│ │(#painel-         │
│ camera)   ││ board) ││(#capt.)││  3d)   ││[Requer    │ │ telemetria)      │
└─────┬─────┘└───┬────┘└───┬────┘└───┬────┘│ Câm.Pausa]│ └──────────────────┘
      │          │         │         ▲     └─────┬─────┘
      │ Pausar/  │ Botão   │ Clique  │ Calibrar/ │ Tools baixar_pdf / baixar_csv
      │ Retomar  │Exportar │ no Card ▼ Voltar    ▼
┌───────────┐┌───┴────┐┌───┴────┐┌────────────┐ [Download Automático PDF / CSV]
│Modal Senha││ Modal  ││Modal de││Calibração  │
│  Câmera   ││Exportar││Detalhes││    3D      │
└───────────┘└───┬────┘└───┬────┘└────────────┘
                 ▼         ▼
            [CSV / PDF] [Confirmação Delete]
```

### Componentes e Recursos Visuais

1. **Tela de Bloqueio (`telas/tela_bloqueio.js`, `app.js` & `tela_bloqueio.css`)**:
   - Exibe o logotipo oficial `confere-horizontal.svg`, mantém o WebSocket desconectado (`autoConnect: false`), bloqueia o acesso inicial (ocultando a barra lateral via CSS `:has()`), restaura sessões ativas automaticamente no `DOMContentLoaded` (`GET /verificar_login`) ou autentica via `POST /login` (recebendo o cookie `HttpOnly` `token_sessao` e acionando `ui.connect()`) com *toast* protegido por `clearTimeout`.
2. **Barra Lateral Persistente (`#barra-lateral`)**:
   - Menu fixo à esquerda com o símbolo `confere-simbolo.svg` (convertido em barra inferior responsiva em telas $\le 820\text{ px}$), navegando entre Câmera, Painel Analítico, Galeria, Modelo 3D, Assistente de IA Local, Popover de Telemetria e Bloqueio (que aciona `POST /logout`, encerra o túnel com `ui.disconnect()` e limpa o quadro de vídeo e caixas em tela).
3. **Painel Flutuante de Telemetria (`componentes/telemetria_placa.js`)**:
   - Polling HTTP sob demanda (`1000 ms` via *hover*, com flag `buscandoDados`) exibindo CPU %, Temperatura °C, RAM (GiB) e estado/espaço do pendrive.
4. **Tela da Câmera ao Vivo em 3 Camadas (`telas/camera/tela_camera.js` & `tela_canvas.js`)**:
   - Empilha `<img id="video">` (stream 15 FPS), `<div id="overlay-camera">` (HUD vetorial em `%` com caixas `.seguro`, `.alerta`, `.perigo` e EPIs tracejados) e `<canvas id="area-risco">` (demarcação retangular 2D), acompanhados do controle autenticado de pausa (`#controle-camera`) e console lateral de logs.
5. **Monitoramento Espacial 3D e Calibração (`telas/3d/tela_3d.js` & `calibrar_3d.js`)**:
   - Cena WebGL em **Three.js** offline com piso redimensionável conforme `calibracao_3d` e representação dos operários em cápsulas tridimensionais (`THREE.CapsuleGeometry(0.25, 1.2, 8, 16)`) coloridas pela paleta Confere (`CORES.conforme`, `CORES.alerta`, `CORES.perigo`) com interpolação linear (`0.15`/frame).
6. **Painel Analítico e Exportadores Desacoplados (`telas/dashboard/`)**:
   - KPIs, gráfico de rosca com cores determinísticas por tipo de infração (`CORES_INFRACAO` em [`assets/js/utils/cores.js`](assets/js/utils/cores.js)) e exportadores `exportarDadosCSV(dados, mostrarMensagem)` e `exportarDadosPDF(dados, mostrarMensagem)` que recebem o notificador por injeção de callback e renderizam o gráfico do PDF em um `<canvas>` *offscreen* (`500×500`) independente de visibilidade de aba.
7. **Galeria de Evidências Multi-operário (`telas/galeria/`)**:
   - Grade com `loading="lazy"`, modal de inspeção com overlay clicável por operário sobre o JPEG original limpo, barras de confiança e exclusão confirmada com *toast* temporizado (`timerGaleria`).
8. **Assistente de IA Local (`telas/chat_llm/llm.js`, `tools_llm.js` & `tela_chat_llm.css`)**:
   - Galeria conversacional com balões alinhados por paridade CSS (`:nth-child(odd)` para perguntas à direita, `:nth-child(even)` para respostas à esquerda e indicador pulsante `:empty::after` `"Gerando resposta..."`), auto-scroll contínuo, botões de **Limpar conversa** e **Parar resposta**, bloqueio automático sincronizado aos eventos `estado_camera` / `estado_camera_aprovado` e execução transparente de downloads PDF/CSV acionados pelas tools do modelo.

### Identidade Visual Confere e Sprite de Ícones SVG

- **Tipografia e Paleta Centralizadas**: Fonte local **Hanken Grotesk** (`assets/libs/fontes/`, pesos 400–700) e tokens de cor espelhados entre `:root` ([`assets/css/style.css`](assets/css/style.css)) e [`assets/js/utils/cores.js`](assets/js/utils/cores.js) — superfícies escuras opacas (`#0e1011`, `#16191b`), destaque *off-white* (`#eceae4`) para ações principais e cores semânticas restritas a estados (**Verde `#3fa66b`**, **Âmbar `#f2a900`** e **Vermelho `#d9473f`**).
- **Sprite Vetorial ([`assets/icones.svg`](assets/icones.svg))**: Reúne **28 ícones SVG** nativos 100% offline (`#escudo`, `#camera`, `#clipboard`, `#alerta`, `#tendencia`, `#relogio`, `#grafico`, `#tabela`, `#mouse`, `#limpar`, `#cadeado`, `#imagem`, `#atualizar`, `#voltar`, `#fechar`, `#confere`, `#x`, `#dashboard`, `#cubo-3d`, `#calibrar`, `#enviar`, `#play`, `#placa`, `#baixar`, `#limpar-chat`, `#parar-stream`, `#seta-cima` e `#chat-ia`).

---

## 📡 Protocolos de Comunicação e APIs

### Rotas HTTP REST (FastAPI)

Registradas em `Servidor._registrar_rotas_http()` ([`python/web/servidor.py`](python/web/servidor.py)) via `self._ui.app.add_api_route`:

| Método | Rota | Autenticação | Parâmetros | Tipo Retorno | Descrição |
| :---: | :--- | :---: | :--- | :---: | :--- |
| `POST` | `/login` | Pública | `{"senha": "<str>"}` (JSON body) | `application/json` | Valida a senha via `Seguranca.validar_senha`, cria sessão em memória e define o cookie `token_sessao` (`HttpOnly`, `Secure`, `SameSite=strict`), ou retorna HTTP `401`. |
| `POST` | `/logout` | Pública | `token_sessao` (cookie) | `application/json` | Revoga o token ativo em `Seguranca.encerrar_sessao`, desconecta todos os sockets ativos daquela sessão e remove o cookie `token_sessao` do navegador. |
| `GET` | `/verificar_login` | Cookie `HttpOnly` | N/A | `application/json` | Protegida por `Depends(_exigir_login)`. Valida/renova o cookie ativo no carregamento da SPA (F5), retornando `{"ok": true}` ou HTTP `401`. |
| `GET` | `/foto/{nome_foto}` | Cookie `HttpOnly` | `nome_foto` (path) | `image/jpeg` | Protegida por `Depends(_exigir_login)`. Consulta `Banco.pegar_foto` (`os.path.basename`) e retorna via `FileResponse`. |
| `GET` | `/listar_ocorrencias` | Cookie `HttpOnly` | N/A | `application/json` | Protegida por `Depends(_exigir_login)`. Retorna ocorrências do SQLite ordenadas por `id DESC`. |
| `GET` | `/foto_calibrar` | Cookie `HttpOnly` | N/A | `image/jpeg` | Protegida por `Depends(_exigir_login)`. Codifica o último quadro em memória (`Deteccao.capturar_imagem`, JPEG `quality=85`) ou retorna HTTP `503`. |
| `GET` | `/dashboard_dados` | Cookie `HttpOnly` | N/A | `application/json` | Protegida por `Depends(_exigir_login)`. Retorna KPIs, taxas percentuais e eventos recentes (`Banco.calcular_dados_dashboard`). |
| `GET` | `/telemetria_placa` | Cookie `HttpOnly` | N/A | `application/json` | Protegida por `Depends(_exigir_login)`. Retorna CPU %, Temperatura °C, RAM (GiB) e estado/espaço do pendrive (`Telemetria.coletar_telemetria`). |
| `DELETE` | `/excluir_ocorrencias` | Cookie `HttpOnly` | `imagem_deletar` (query),<br>`id` (query) | `application/json` (`null`) | Protegida por `Depends(_exigir_login)`. Remove o JPEG no pendrive (`os.path.basename`) e apaga o registro no SQLite. |

---

### Mensageria WebSocket (`WebUI`)

Comunicação bidirecional via Socket.IO gerenciada pela classe `Servidor` ([`python/web/servidor.py`](python/web/servidor.py)) — **autenticada no handshake via cookie `HttpOnly` `token_sessao`**, com **9 eventos recebidos** (todos protegidos por `_registrar_websocket_protegido`) e **17 eventos emitidos** (isolados entre `room=_SALA_AUTENTICADOS` e `room=cliente`):

| Evento | Direção | Escopo | Payload | Descrição |
| :--- | :---: | :---: | :--- | :--- |
| `frame_camera` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `{"frame": "<base64_jpeg>"}` | Transmite quadros ao vivo (~15 FPS, JPEG `quality=55`) apenas aos clientes autenticados. |
| `caixas_inferencia` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `{"operarios": [...]}` | Transmite caixas delimitadoras, `#ID`, EPIs associados e classificações para o HUD `#overlay-camera`. |
| `area_marcada` | Cliente ➔ Servidor | Sessão WS válida | `{"x1": N, "y1": N, "x2": N, "y2": N}` | Define e ativa as coordenadas do retângulo 2D de área de risco (`self._box_risco`). |
| `limpar_box_risco` | Cliente ➔ Servidor | Sessão WS válida | `{}` | Desativa e limpa a área de risco ativa (`self._box_risco = None`). |
| `retornar_box_risco` | Cliente ➔ Servidor | Sessão WS válida | `{}` | Solicita as coordenadas atuais da área de risco ao conectar/reconectar (`ui.on_connect`). |
| `box_risco` | Servidor ➔ Cliente | `room=cliente` | `[x1, y1, x2, y2]` ou `null` | Sincroniza o retângulo da área de risco no canvas do cliente solicitante. |
| `alternar_estado_camera` | Cliente ➔ Servidor | Sessão WS válida | `{"senha": "<string>"}` | Solicita pausa ou retomada da câmera mediante senha (interrompendo o LLM caso ativo). |
| `estado_camera_aprovado` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `{"estado": <bool>}` | Confirma a alternância (`true` = pausada / chat liberado; `false` = ativa / chat bloqueado). |
| `estado_camera_negada` | Servidor ➔ Cliente | `room=cliente` | `{}` | Indica senha inválida ao tentar pausar/retomar a câmera. |
| `estado_camera_erro` | Servidor ➔ Cliente | `room=cliente` | `{}` | Notifica falha física ao tentar alternar o estado da câmera. |
| `retornar_estado_camera` | Cliente ➔ Servidor | Sessão WS válida | `{}` | Solicita o estado atual de pausa da câmera ao conectar/reconectar (`ui.on_connect`). |
| `estado_camera` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `{"estado": <bool>}` | Sincroniza controles da câmera e bloqueio/liberação da aba de Chat LLM. |
| `dados_calibracao` | Cliente ➔ Servidor | Sessão WS válida | `{"pontos_foto": [[x,y], ...], "largura": N, "comprimento": N}` | Envia os 4 pontos e dimensões reais em metros para cálculo da homografia. |
| `dados_salvos` | Servidor ➔ Cliente | `room=cliente` | `{"sucesso": <bool>}` | Confirma se a calibração 3D foi gravada com sucesso no pendrive. |
| `retornar_calibracao` | Cliente ➔ Servidor | Sessão WS válida | `{}` | Solicita a calibração 3D ativa ao abrir `#tela-3d`. |
| `calibracao_3d` | Servidor ➔ Cliente | `room=cliente` | `{"pontos_foto": [...], "largura": N, "comprimento": N}` | Retorna dimensões calibradas para ajustar piso e grade no Three.js do cliente solicitante. |
| `operarios_3d` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `[{"id": N, "x": N, "z": N, "tem_capacete": bool, "tem_colete": bool, "risco": bool}, ...]` | Transmite coordenadas em metros e conformidade para as cápsulas 3D. |
| `log_deteccao` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `<string>` | Envia logs operacionais e alertas em tempo real para o console lateral. |
| `rodar_inferencia_llm` | Cliente ➔ Servidor | Sessão WS válida | `{"prompt": "<string>"}` | Envia uma pergunta ou comando de exportação ao Assistente de IA Local (`ChatLLM.executar_inferencia`). |
| `executar_comando_llm` | Cliente ➔ Servidor | Sessão WS válida | `{"comando": "parar" \| "limpar"}` | Interrompe o stream em andamento ou limpa a memória conversacional do LLM. |
| `criar_novo_campo` | Servidor ➔ Cliente | `room=cliente` | `{}` | Cria o balão de resposta da IA na galeria do cliente solicitante antes do primeiro token. |
| `resposta` | Servidor ➔ Cliente | `room=cliente` | `<string chunk>` | Transmite cada token/trecho gerado pelo `chat_stream` do Qwen 3.5 em tempo real. |
| `estado_inferencia` | Servidor ➔ Cliente | `_SALA_AUTENTICADOS` | `<bool>` | Sinaliza via *push* se o motor LLM está ocupado (`true`) ou livre (`false`), tratando respostas interrompidas. |
| `erro` | Servidor ➔ Cliente | `room=cliente` | `<string>` | Exibe notificações *toast* de trava de câmera, inferência concorrente ou interrupção no Chat LLM. |
| `baixar_pdf` | Servidor ➔ Cliente | `room=cliente_atual` | `{}` | Disparado pela tool `baixar_pdf()` para iniciar a geração e download do PDF no navegador do solicitante. |
| `baixar_csv` | Servidor ➔ Cliente | `room=cliente_atual` | `{}` | Disparado pela tool `baixar_csv()` para iniciar a geração e download do CSV no navegador do solicitante. |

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
- `[BANCO]: Tabela de ocorrências pronta!` / `[ERRO]: Banco de dados não iniciado` *(throttle de 5 s)* / `[ERRO]: Não foi possivel criar as pastas do banco`
- `[AVISO]: O banco está cheio, removendo ocorrencias mais antigas` *(throttle de 5 s)* / `[AVISO]: Lote de 10 ocorrencias removido`
- `[SUCESSO]: Armazenamento liberado` / `[ERRO]: O pendrive está lotado de arquivos externos, exclua os arquivos manualmente` *(throttle de 5 s)*
- `[SUCESSO]: Imagem salva!` / `[ERRO]: Falha ao abrir o arquivo para gravar a imagem` *(throttle de 5 s)*
- `[ERRO]: Falha no banco de dados | detalhes do erro: <mensagem>`
- `[AVISO]: Deletando imagem capturada do sistema`
- `[AVISO]: Não existe registros nesse caminho!` *(throttle de 5 s)*

#### Logs locais exclusivos do console do backend (`stdout`)
- `main.py`: `[ERRO]: Não foi possivel acessar a câmera` / `[ERRO]: Não foi possivel carregar o modelo` / `[DETALHES]: <erro>` (seguido de `sys.exit(1)`).
- `visao/camera/detector.py`: `[ERRO]: Falha na captura do frame` / `[ERRO DETECCAO]: <erro>` e impressão de `_dados_operario` ao registrar salvamento.
- `visao/homografia.py`: `[SUCESSO]: Arquivo salvo`, `[SUCESSO]: Arquivo JSON carregado`, `[ERRO]: Matriz vazia`, `[ERRO]: Falha ao montar o pendrive`, `[ERRO]: Não foi possivel criar a pasta para salvar a calibração 3d`, `[ERRO]: Arquivo não encontrado`, `[ERRO]: Erro ao carregar o arquivo JSON`.
- `sistema/banco.py`: `[ERRO]: Falha na leitura das pastas`.
- `sistema/llm/chat_llm.py`: `[ERRO] Falha na inferencia do modelo` / `[ERRO]: Falha ao executar o comando no chat` + `[DETALHES]: <erro>`.
- `sistema/telemetria.py`: `[ERRO]: Não foi possivel ler os arquivos do sistema`, `[ERRO]: Não foi possivel ler a temperatura`, `[ERRO]: Não foi possivel pegar os dados de armazenamento do pendrive`.

---

## 🚀 Guia de Configuração e Execução

### Pré-requisitos

1. Placa **Arduino UNO Q** acessível na rede local via **SSH**, alimentada por uma **fonte de 5V / 3A** para estabilidade sob carga neural (NCNN / `llama.cpp` + câmera USB + pendrive).
2. Software **Arduino App Lab** instalado, com o modelo local **`llamacpp:Qwen3.5-0.8B-Q4_0`** disponível no serviço `arduino:llm`.
3. Bibliotecas Python **NumPy**, **psutil** e **ncnn**, declaradas em [`python/requirements.txt`](python/requirements.txt) e instaladas automaticamente no contêiner (junto ao **OpenCV** da imagem base).
4. Modelo YOLOv11s convertido para NCNN (`epis_yolo11s_320.ncnn.param` e `epis_yolo11s_320.ncnn.bin`) presente em `python/modelo_yolo/`.
5. Câmera USB compatível conectada à placa (`/dev/video0`, índice `0`).
6. Pendrive USB formatado (FAT32 ou ext4) montado em `/app/pendrive` (o sistema criará automaticamente `/app/pendrive/confere/` para armazenar `dados.json`, `banco/seguranca.db` e `banco/evidencias/`).

### Configuração de Credenciais e Parâmetros

Por segurança, `python/config.py` não é versionado pelo Git (incluso em [`.gitignore`](.gitignore)). Ele armazena exclusivamente o **hash e o salt `scrypt` em `bytes`**, as **constantes anatômicas** e o ponto de montagem do pendrive:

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
3. Clique em **Run**. O App Lab subirá o serviço `arduino:llm` (`LLAMA_ARG_CTX_SIZE=1280`) e o contêiner principal, que mapeará os sensores térmicos da CPU, carregará o `epis_yolo11s_320.ncnn`, registrará as 3 tools do Assistente LLM, restaurará `dados.json` (se existir), inicializará a câmera USB e subirá o servidor web.
4. Acesse no navegador `https://<ip-da-placa>:7000` (aceitando o certificado TLS autoassinado local da placa no primeiro acesso) e insira a senha configurada para desbloquear o painel **Confere**.

### Calibrando o Espaço 3D

1. Com a **câmera ativa (não pausada)** e o **pendrive montado**, acesse **Modelo 3D** (`#modelo-3d`) na barra lateral e clique em **Calibrar** (`#calibrar-3d`).
2. Sobre o quadro capturado, marque **4 pontos no plano do chão** formando um retângulo real na ordem sequencial:
   - **Ponto 1** $\rightarrow (0,\; 0)$ *(canto fundo-esquerdo)*
   - **Ponto 2** $\rightarrow (\text{largura},\; 0)$ *(canto fundo-direito)*
   - **Ponto 3** $\rightarrow (\text{largura},\; \text{comprimento})$ *(canto frontal-direito)*
   - **Ponto 4** $\rightarrow (0,\; \text{comprimento})$ *(canto frontal-esquerdo)*
3. Informe **largura** e **comprimento** reais em metros (`> 0`) e clique em **Enviar**. Após o toast de confirmação, clique em **Voltar** para visualizar a projeção 3D calibrada.

### Utilizando o Assistente de IA Local

1. Na tela de **Câmera**, clique em **Pausar câmera** (`#controle-camera`) e confirme sua senha para suspender a visão computacional e liberar os recursos de hardware da placa.
2. Acesse o ícone **Assistente de IA Local** (`#botao-chat-llm`) na barra lateral.
3. Faça perguntas analíticas sobre o banco de dados (ex.: *"Quantos registros o banco tem?"*, *"Qual foi a última ocorrência registrada?"*, *"Quais são as porcentagens por infração?"*) ou solicite relatórios (ex.: *"Exportar banco em PDF"*, *"Baixar relatório em CSV"*).

---

### Ajustes e Calibração de Parâmetros

| Parâmetro | Arquivo / Referência | Padrão | Descrição do Impacto |
| :--- | :--- | :---: | :--- |
| **Resolução e FPS da Câmera** | [`python/main.py`](python/main.py) — `Camera(...)` | `(640, 480)` @ `15` FPS | Resolução nativa e taxa de quadros transmitida pela thread `iniciar_camera`. |
| **Tentativas de Conexão USB** | [`python/main.py`](python/main.py) — `camera.first_connection_max_retries` | `2` | Limita retentativas ao iniciar ou retomar uma câmera desconectada. |
| **Espera em Pausa** | [`python/visao/camera/controle_camera.py`](python/visao/camera/controle_camera.py) — `capture` | `0.3` s | `time.sleep` enquanto pausada para evitar *busy-wait*. |
| **Entrada do Modelo YOLO** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., tamanho_entrada=...)` | `320` (`320×320`) | Dimensão de entrada com *Letterbox* (`320×240` + bordas `40 px`). |
| **Limiar de Confiança YOLO** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., confianca=...)` | `0.62` | Confiança mínima exigida no pré-filtro vetorial e por classe antes do NMS. |
| **Limiar de NMS (IoU)** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., limiar_nms=...)` | `0.45` | Sobreposição máxima permitida entre caixas da mesma classe em `_nms_numpy`. |
| **Threads NCNN (OpenMP)** | [`python/main.py`](python/main.py) — `ModeloYoloNCNN(..., num_threads=...)` | `3` | Núcleos Cortex-A53 dedicados ao YOLO (`lightmode=True`, `openmp_blocktime=0`). |
| **Janela de Contexto LLM** | [`app.yaml`](app.yaml) — `LLAMA_ARG_CTX_SIZE` / `LLAMA_ARG_THREADS` | `"1280"` / `"4"` | Teto do KV Cache no `llama.cpp` dimensionado para estabilidade nos ~1,7 GiB de RAM da UNO Q. |
| **Geração e Memória LLM** | [`python/main.py`](python/main.py) — `LargeLanguageModel(...)` | `max_tokens=512`, `temp=0.1`, `mem=6` | Limite de saída, temperatura baixa para determinismo nas tools e janela de 6 mensagens. |
| **Expiração de Sessão HTTP/WS** | [`python/web/seguranca.py`](python/web/seguranca.py) — `_TEMPO_EXPIRAR` | `1800` s (`30` min) | TTL deslizante dos tokens de cookie `HttpOnly` validados em cada requisição HTTP e comando WebSocket. |
| **Retenção do Banco (Teto / Lote)** | [`python/sistema/banco.py`](python/sistema/banco.py) — `_MAX_REGISTROS` / `_LOTE_REMOCAO` | `2000` / `10` | Limite máximo de ocorrências no SQLite antes da rotação automática FIFO em lotes de 10 registros. |
| **Reserva e Cota Mínima USB** | [`python/sistema/banco.py`](python/sistema/banco.py) — `_LIMITE_LIVRE_BYTES` / `_COTA_MINIMA_BYTES` | `100` MiB / `20` MiB | Espaço livre exigido no pendrive e cota mínima protegida do sistema contra exclusão por arquivos externos (`_LIMITE_TENTATIVAS=150`). |
| **Timeout SQLite** | [`python/sistema/banco.py`](python/sistema/banco.py) — `sqlite3.connect(..., timeout=...)` | `10.0` s | Tempo máximo de espera por lock de arquivo SQLite em mídia USB, combinado ao `threading.RLock`. |
| **Fuso Horário do Banco** | [`python/sistema/banco.py`](python/sistema/banco.py) — `self._FUSO_BR` | `UTC-3` (`timedelta(hours=-3)`) | Garante timestamps em horário de Brasília independente do fuso UTC do Docker. |
| **Qualidade JPEG (Stream / Banco)** | [`python/visao/camera/detector.py`](python/visao/camera/detector.py) | `55` / `85` | Compressão leve para baixa latência no stream e alta nitidez nas evidências/calibração. |
| **Throttle de Logs e Erros** | [`python/visao/camera/detector.py`](python/visao/camera/detector.py) & [`python/sistema/banco.py`](python/sistema/banco.py) | `5` s | Intervalo mínimo entre alertas de detecção e entre avisos repetidos de erro de armazenamento. |
| **Tracking e Cooldown por ID** | [`python/visao/camera/detector.py`](python/visao/camera/detector.py) — `_rastrear_operarios` | `< 120` px / `20` s | Distância máxima entre centroides e tempo de expurgo/cooldown entre gravações do mesmo `#ID`. |
| **Zonas Anatômicas** | `python/config.py` — `CABECA`, `TRONCO`, `TESTA_OPERARIO`, `PEITO` | `(-0.15, 0.35)`, `(0.36, 0.80)`, `0.10`, `0.55` | Frações verticais da caixa do operário para validação e associação espacial dos EPIs. |
| **Gráfico Offscreen do PDF** | [`assets/js/telas/dashboard/exportar_pdf.js`](assets/js/telas/dashboard/exportar_pdf.js) | `500 × 500` px (`dpr=1`) | Canvas temporário sem animação para exportação nítida do gráfico em qualquer tela. |
| **Cena 3D (Piso / Suavização / Expiração)** | [`assets/js/telas/3d/tela_3d.js`](assets/js/telas/3d/tela_3d.js) | `4×3` m / `0.15` / `1500` ms | Piso padrão pré-calibração, interpolação por frame e remoção de cápsulas inativas. |

---

## 👥 Autoria e Créditos

Projeto desenvolvido como Trabalho de Conclusão de Curso (**TCC**) por:

- **Lucas Perine** ([GitHub](https://github.com/LucasPerine93))
- **Victor Rodrigues** ([GitHub](https://github.com/victorvrf))

**Foco da Pesquisa**: Aplicação prática de Inteligência Artificial Embarcada Multimodal (Visão Computacional C++/NCNN + Agentes LLM Locais com *Function Calling*), Arquitetura de Software Concorrente e Gêmeos Digitais 3D na mitigação de acidentes de trabalho e automação da fiscalização de conformidade em ambientes industriais de alto risco.
