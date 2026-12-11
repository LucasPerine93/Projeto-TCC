# 🛡️ Painel de Monitoramento e Detecção de EPIs

Sistema autônomo embarcado de monitoramento em tempo real, auditoria e gestão de Equipamentos de Proteção Individual (**EPIs**) — com detecção simultânea de **Capacete** e **Colete Refletivo** —, fiscalização dinâmica de **Área de Risco**, **visualização espacial 3D ao vivo** por homografia (Three.js offline), **telemetria de hardware em tempo real**, **exportação offline de relatórios em CSV e PDF** e **controle autenticado de pausa/retomada da câmera e da inferência**. Desenvolvido para a placa **Arduino UNO Q** através do ecossistema **Arduino App Lab**, combinando inferência neural local via **YOLOv11n** (Edge Impulse), backend modular em **Python** (FastAPI / Socket.IO via `WebUI`) e uma interface web moderna do tipo Single Page Application (**SPA**) em Vanilla JavaScript e CSS modulares.

---

## 📋 Sumário

- [Visão Geral](#-visão-geral)
- [Principais Funcionalidades](#-principais-funcionalidades)
- [Hardware e Plataforma Embarcada](#-hardware-e-plataforma-embarcada)
- [Estrutura Completa de Diretórios](#-estrutura-completa-de-diretórios)
- [Engenharia e Arquitetura do Pipeline](#-engenharia-e-arquitetura-do-pipeline)
  - [1. Fluxo de Processamento de Dados](#1-fluxo-de-processamento-de-dados)
  - [2. Ponto de Entrada (`main.py`)](#2-ponto-de-entrada-mainpy)
  - [3. Controle de Câmera e Pausa (`visao/camera.py`)](#3-controle-de-câmera-e-pausa-visaocamerapy)
  - [4. Detecção, Associação Anatômica e Tracking (`visao/detector.py`)](#4-detecção-associação-anatômica-e-tracking-visaodetectorpy)
  - [5. Homografia e Projeção 3D (`visao/homografia.py`)](#5-homografia-e-projeção-3d-visaohomografiapy)
  - [6. Autenticação e Segurança Criptográfica (`web/seguranca.py` & `config.py`)](#6-autenticação-e-segurança-criptográfica-websegurancapy--configpy)
  - [7. Servidor de Aplicação e Barramento em Tempo Real (`web/servidor.py`)](#7-servidor-de-aplicação-e-barramento-em-tempo-real-webservidorpy)
  - [8. Persistência e Agregação de Ocorrências (`sistema/banco.py`)](#8-persistência-e-agregação-de-ocorrências-sistemabancopy)
  - [9. Telemetria de Hardware e Monitoramento USB (`sistema/telemetria.py` & `sistema/pendrive.py`)](#9-telemetria-de-hardware-e-monitoramento-usb-sistematelemetriapy--sistemapendrivepy)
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

O sistema opera **100% no dispositivo (Edge Computing) e totalmente offline**, executando a inferência neural, a validação geométrica de conformidade, a projeção espacial 3D por homografia, a gestão de banco de dados e a disponibilização da interface web (com todas as bibliotecas JavaScript embarcadas localmente) na placa Arduino UNO Q, sem depender de conexão com nuvem ou serviços externos.

---

## ✨ Principais Funcionalidades

- **Detecção Simultânea de Múltiplas Classes**: Identifica operários (`person`), capacetes de proteção (`helmet`) e coletes refletivos (`vest`).
- **Validação Anatômica Espacial**: Algoritmo geométrico com faixas configuráveis em `python/config.py` que restringe a validação do capacete à região da cabeça/testa e do colete à região do tronco/peito, associando o EPI ao operário mais próximo via distância euclidiana.
- **Demarcação Dinâmica de Área de Risco**: Ferramenta interativa no frontend onde o operador clica e arrasta sobre a transmissão de vídeo para delimitar uma zona perigosa retangular em vermelho translúcido em tempo real.
- **Controle Autenticado de Pausa da Câmera e Inferência**: Botão dedicado na tela de vídeo que permite pausar e retomar o hardware da câmera (`CameraPausavel`, com `threading.Lock`) e suspender o processamento de callbacks de inferência mediante confirmação de senha `scrypt`. Configura `camera.first_connection_max_retries = 1` para falha imediata caso a câmera USB esteja desconectada (evitando ~3 min de espera das 10 retentativas padrão da `base_camera`), tratando falhas via retorno `None` e evento `estado_camera_erro`. Exibe banner fixo pulsante (`MONITORAMENTO PAUSADO`) na tela da câmera e sincroniza o estado entre clientes conectados.
- **Visualização Espacial 3D ao Vivo (Offline)**: Cena interativa em **Three.js** (`OrbitControls`) 100% local que projeta a posição real dos operários em metros no plano $XZ$ a partir da base da caixa delimitadora, utilizando matriz de homografia $3 \times 3$ calculada via **DLT/SVD** (`numpy`). Os operários são renderizados como cilindros com interpolação suave de movimento, remoção automática por inatividade (`1,5 s`) e código de cores por conformidade (**Conforme**, **Parcial** e **Risco**).
- **Calibração 3D por 4 Pontos**: Tela dedicada que captura um quadro atual da câmera (`GET /foto_calibrar`), permite marcar 4 pontos de referência no chão e informar as dimensões reais (largura e comprimento em metros), salvando a calibração no pendrive (`/app/pendrive/dados.json`) com confirmação real do servidor (`dados_salvos`) e recarregamento automático na inicialização.
- **Rastreamento Multi-operário (Tracking Temporal)**: Identifica e associa cada operário por ID único entre quadros consecutivos por distância euclidiana de centroides ($< 110$ px), expurgando cadastros inativos após 20 segundos de ausência.
- **Cooldown Inteligente de Persistência**: Evita saturação do armazenamento físico e gravações em rajada, aplicando um intervalo mínimo de 20 segundos entre salvamentos para um mesmo indivíduo rastreado (atualizado exclusivamente quando `banco.salvar_ocorrencias()` retorna `True`, confirmando a gravação do JPEG e do registro no SQLite).
- **Registro Fotográfico e Telemetria de Infrações**: Salva o quadro original limpo da infração em JPEG no pendrive acompanhado das coordenadas do centroide (`posicao_x`, `posicao_y`), pontuações de confiança, carimbo de data/hora (ISO 8601) e do contexto completo de todos os operários detectados no frame (`deteccoes_frame` em JSON). Em caso de erro SQLite, executa *rollback* físico removendo a imagem recém-gravada para evitar arquivos órfãos.
- **Classificação em 4 Categorias de Ocorrência (com prioridade)**: Centralizada em `classificar_operario()`, persiste exclusivamente eventos de não conformidade ou incursão em risco, na seguinte ordem de prioridade:
  1. `Operario na area de risco`
  2. `Sem colete`
  3. `Sem capacete`
  4. `Sem capacete e colete`
  *(Operários classificados como `Operario seguro` — com capacete, colete e fora da área de risco — não disparam gravação própria no banco; continuam sendo projetados no modelo 3D como **Conforme**, incluídos no contexto `deteccoes_frame` quando coexistem com um infrator no mesmo quadro e geram log `[OK]` com intervalo mínimo de 5 segundos.)*
- **Segurança Criptográfica com `scrypt`**: Armazena apenas o **hash** (`HASH_SALVO`) e o **salt** (`SALT_SALVO`) pré-derivados em `python/config.py` (sem senha em texto puro). As tentativas de login e de pausa/retomada da câmera são validadas com `hashlib.scrypt` e comparação em tempo constante (`secrets.compare_digest`), prevenindo ataques de força bruta e *timing attacks*.
- **Isolamento de Respostas de Autenticação e Feedback**: As respostas individuais de login (`liberado`, `rejeitado`), recusa/erro de pausa (`estado_camera_negada`, `estado_camera_erro`) e status de salvamento da calibração 3D (`dados_salvos`) utilizam `room=cliente`, garantindo que apenas a estação solicitante receba o desbloqueio ou a notificação correspondente.
- **Navegação por Barra Lateral Persistente com Telemetria**: Menu lateral fixo (`#barra-lateral`, convertido em barra inferior responsiva em telas $\le 820\text{ px}$) com acesso direto à Câmera ao Vivo, Painel Analítico, Galeria de Infrações, Modelo 3D, **Popover de Telemetria da Placa** (acionado por *hover*) e Bloqueio do Painel.
- **Telemetria de Hardware em Tempo Real (Arduino UNO Q + Pendrive)**: Painel flutuante sob demanda (polling HTTP de `1 s` ativo apenas enquanto o popover está aberto, com trava anti-sobreposição de requisições) exibindo uso percentual da CPU, **temperatura dos clusters de CPU** lida diretamente via `sysfs` (`/sys/class/thermal/thermal_zone*/temp` para `cpuss0-thermal` e `cpuss1-thermal` em `< 2 ms`, contornando o gargalo de ~5 s de varredura de sensores Wi-Fi no `psutil`), memória RAM (usada/total em GiB) e status/capacidade/espaço livre do pendrive USB.
- **Painel Analítico de Conformidade (Dashboard) e Exportação Offline**:
  - 4 cartões de KPIs: Total de Observações, Tipos de Infração, Infração Mais Comum e Última Ocorrência.
  - Gráfico em rosca (**Chart.js v4.4.4**) exibindo a distribuição quantitativa das ocorrências (com taxas percentuais também calculadas e fornecidas pela API).
  - Tabela rolável com cabeçalho fixo (`sticky`) exibindo o histórico detalhado dos eventos recentes ordenados do mais novo para o mais antigo.
  - **Exportação de Relatórios em CSV e PDF (100% Client-Side e Offline)**: Modal dedicado (`#modos-exportacao`) permitindo baixar os dados diretamente pelo navegador (sem sobrecarregar a placa):
    - **CSV**: gerado em Vanilla JS puro com BOM UTF-8 (`\uFEFF`) e separador `;` (abertura nativa com acentos no Microsoft Excel `pt-BR`), contendo bloco de KPIs e tabela completa de ocorrências.
    - **PDF**: gerado localmente via **jsPDF** + **jsPDF-AutoTable** em formato A4, contendo cabeçalho com carimbo de data/hora, tabela de KPIs, captura dinâmica do gráfico Chart.js (com troca instantânea e sem animação da cor da legenda para contraste em fundo branco) e tabela completa com paginação automática.
- **Galeria de Evidências Fotográficas com Overlay Interativo Multi-operário**:
  - Grade responsiva de miniaturas com carregamento sob demanda (`loading="lazy"`), selo de câmera, tipo de ocorrência, `#id` e data/hora formatada.
  - Modal de inspeção ampliada com **overlay HTML interativo em `%`** sobre a foto original preservada no pendrive: cada operário do frame é renderizado como um botão clicável (`.box-operario` com etiqueta `#1`, `#2`..., cor vermelha para infração ou verde para `Operario seguro` e `z-index` inversamente proporcional à área para lidar com sobreposições), acompanhado das caixas tracejadas de capacete e colete (`pointer-events: none`).
  - Seleção automática do infrator principal (`principal: true`) ao abrir o modal e atualização instantânea dos metadados (data/hora, status/infração com selo verde para `Operario seguro`, centroide `X`/`Y`) e barras dinâmicas de confiança (Alta $\ge 75\%$, Média $\ge 50\%$, Baixa $< 50\%$) ao clicar em cada operário.
  - Exclusão física segura da imagem (`os.path.basename` contra *directory traversal*) e remoção do registro no banco com diálogo modal de confirmação e balão flutuante de status.
- **Transmissão de Vídeo e Feed de Logs**: Stream de baixa latência na porta `4912` e console lateral de logs transmitido via WebSockets (com intervalo mínimo de 5 segundos entre lotes de logs de detecção).

---

## 🖥️ Hardware e Plataforma Embarcada

| Componente | Especificação | Descrição |
| :--- | :--- | :--- |
| **Placa** | Arduino UNO Q | Plataforma computacional embarcada que executa o sistema operacional, inferência e serviços web. |
| **Ambiente de Execução** | Arduino App Lab | Orquestrador de contêineres e ciclo de vida dos módulos (bricks) da aplicação. |
| **Bricks Ativos** | `arduino:video_object_detection`<br>`arduino:web_ui` | Bloco de visão computacional acelerada e servidor da interface de usuário (`app.yaml`). |
| **Modelo de IA** | `ei-model-1127250-2` | Rede neural YOLOv11n compilada e otimizada via Edge Impulse para detecção de operários, capacetes e coletes. |
| **Câmera** | Câmera USB (índice `0`) | Resolução de captura configurada em **640×480** pixels a **10 FPS**, gerenciada pelo wrapper pausável `CameraPausavel` com pré-visualização ativa. |
| **Armazenamento Externo** | Pendrive USB (`/app/pendrive`) | Unidade de montagem obrigatória contendo o banco SQLite (`seguranca.db`), o repositório de fotos (`evidencias/`) e a calibração 3D (`dados.json`). |

---

## 📁 Estrutura Completa de Diretórios

```text
Projeto-TCC/
├── app.yaml                                  # Definição e configuração dos bricks do Arduino App Lab
├── README.md                                 # Documentação técnica e operacional do projeto
├── .gitignore                                # Regras de exclusão do Git (credenciais e arquivos locais não versionados)
├── python/                                   # Backend em Python organizado por pacotes de domínio
│   ├── main.py                               # Ponto de entrada — imports, calibração 3D, sensores CPU e App.run()
│   ├── requirements.txt                      # Dependências externas Python (numpy, psutil) lidas pelo contêiner Docker
│   ├── config.py                             # Hash/salt scrypt, zonas anatômicas e CAMINHO_PENDRIVE (não versionado)
│   ├── config.example.py                     # Template de referência para criação do config.py
│   ├── visao/                                # Pacote de visão computacional e geometria projetiva
│   │   ├── __init__.py
│   │   ├── camera.py                         # Instância da câmera USB e wrapper thread-safe CameraPausavel
│   │   ├── detector.py                       # Inferência YOLO, zonas anatômicas, tracking, snapshot JPEG e envio 3D
│   │   └── homografia.py                     # Cálculo DLT/SVD da homografia, projeção pixel→metro e dados.json
│   ├── web/                                  # Pacote de comunicação web e autenticação
│   │   ├── __init__.py
│   │   ├── seguranca.py                      # Validação de senha via hashlib.scrypt e secrets.compare_digest
│   │   └── servidor.py                       # Instância WebUI, rotas FastAPI e despachante de eventos WebSocket
│   └── sistema/                              # Pacote de persistência, armazenamento externo e telemetria
│       ├── __init__.py
│       ├── banco.py                          # Gestão do SQLite, gravação/leitura de evidências e agregação de KPIs
│       ├── pendrive.py                       # Verificação centralizada de montagem da unidade USB (os.path.ismount)
│       └── telemetria.py                     # Coleta de uso/temperatura da CPU (sysfs), RAM e espaço do pendrive
└── assets/                                   # Frontend da Interface Web (Single Page Application 100% offline)
    ├── index.html                            # Marcação estrutural das 6 telas, barra lateral (com telemetria) e 4 modais
    ├── icones.svg                            # Sprite com 24 ícones vetoriais SVG reutilizáveis
    ├── css/                                  # Folhas de estilo modulares com CSS Cascade Layers (@layer global, telas)
    │   ├── style.css                         # Orquestrador (@layer/@import), variáveis :root, botões e barra lateral
    │   ├── telemetria_placa.css              # Popover flutuante de telemetria, moldura animada e responsividade
    │   ├── tela_bloqueio.css                 # Layout e animações da tela de autenticação
    │   ├── tela_camera.css                   # Stream, canvas de risco, console de logs, banner e modal de pausa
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
    │   │   │   └── overlay_deteccoes.js      # Overlay interativo em % (botões clicáveis de operários e caixas de EPIs)
    │   │   ├── camera/
    │   │   │   ├── tela_camera.js            # Iframe de vídeo, logs, navegação lateral e pausa autenticada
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
         [ Câmera USB (640×480 @ 10 FPS) ]
                         │
                         ▼
   [ visao/camera.py: CameraPausavel (Lock) ] ──(pausada?)──> sleep(0.2s) / None
         │                               │
         │ capture()                     │ capture() via GET /foto_calibrar
         ▼                               ▼
 [ Brick: VideoObjectDetection ]   [ visao/detector.py: capturar_imagem (JPEG q=85) ]
   │ (YOLOv11n)          │               │
   │                     ▼               ▼
   │        HTTP Stream (:4912/embed)  [ telas/3d/calibrar_3d.js (4 pts + L×C em m) ]
   │                     │               │ WS: dados_calibracao
   ▼ Callback            ▼               ▼
 [ visao/detector.py:  [ Iframe UI ]  [ visao/homografia.py: salvar_calibracao (SVD) ]
   operario_detectado ]                  │
   (ignora se frame == None              ▼
    ou camera pausada)              [ /app/pendrive/dados.json ]
         │                               │
         ▼                               └────────────────────────────┐ (matriz_atual)
 [ visao/detector.py: organizar_dado ]                                │
   ├── Retorna se person == []                                        │
   ├── Validação Anatômica (config.py)                                │
   │   • Cabeça: [-15%, +35%]                                         │
   │   • Tronco: [+36%, +80%]                                         │
   └── Área de Risco (centroide)                                      │
         │ (execução sequencial 1 → 2 → 3)                            │
         ▼                                                            │
 1. [ analisar_seguranca ]  ──> WS: log_deteccao (throttle > 5 s)     │
         │                                                            │
         ▼                                                            │
 2. [ rastrear_operarios ] ───────────(atribui operario.id)───────────┼──┐
    - Distância < 110 px                                              │  │
    - Limpeza > 20 s                                                  ▼  ▼
    - Cooldown > 20 s / ID (se salvou)                    3. [ enviar_dados_3d ]
         │                                                   - Base ((x1+x2)/2, y2)
         ▼ (se infração/risco)                               - pixel_para_metro (H)
 [ filtrar_salvamento ] ──> classificar_operario + lista_frame        - WS: operarios_3d
         │                                                            │
         ▼                                                            ▼
 [ sistema/banco.py: salvar_ocorrencias -> bool ]          [ telas/3d/tela_3d.js ]
   ├── Valida USB (sistema/pendrive.py + config.CAMINHO_PENDRIVE)
   ├── Grava JPEG limpo em /app/pendrive/evidencias/ (try/except OSError)
   └── Insere no SQLite (+ deteccoes_frame JSON; rollback físico em erro)
         │
         ▼
 [ web/servidor.py: FastAPI / WebSockets ] ───> [ Interface Web SPA ]
         ▲                                         ├── Dashboard → CSV / PDF (client-side)
         │ GET /telemetria_placa (hover @ 1 s)     └── Popover Telemetria (componentes/)
 [ sistema/telemetria.py ]
   ├── CPU/RAM/Disco: psutil
   └── Temp. CPU: /sys/class/thermal/thermal_zone*/temp (cpuss0/cpuss1)
```

---

### 2. Ponto de Entrada (`main.py`)

O módulo [`python/main.py`](python/main.py) atua como orquestrador de inicialização do ciclo de vida da aplicação. Ele importa os módulos organizados nos pacotes `visao`, `web` e `sistema` (além de `config`), carrega eventual calibração 3D já persistida no pendrive via `homografia.carregar_calibracao()`, mapeia uma única vez os caminhos de temperatura dos clusters da CPU via `telemetria.mapear_sensores_cpu()` e cede o controle ao orquestrador do Arduino através de `App.run()`.

```python
from arduino.app_utils import App
from visao import detector
from visao import camera
from visao import homografia
from web import seguranca
from web import servidor
from sistema import banco
from sistema import telemetria
from sistema import pendrive
import config


# Calibrar o ambiente 3D
homografia.carregar_calibracao()

# Mapeia os sensores de temperatura da CPU
telemetria.mapear_sensores_cpu()

App.run()
```

---

### 3. Controle de Câmera e Pausa (`visao/camera.py`)

O módulo [`python/visao/camera.py`](python/visao/camera.py) encapsula o dispositivo físico de vídeo para permitir pausar e retomar a captura e a inferência com segurança entre threads:

- **Instância de Hardware**: Cria `Camera(source=0, resolution=(640, 480), fps=10)` e configura `camera.first_connection_max_retries = 1` (atributo herdado de `base_camera` em `arduino.app_peripherals.camera`). Esse ajuste elimina a espera de cerca de 3 minutos das 10 retentativas padrão caso a câmera USB seja desconectada ao retomar o vídeo, sem precisar modificar ou duplicar o código-fonte do brick da Arduino.
- **Wrapper `CameraPausavel`**:
  - Mantém os atributos `_camera`, `pausada` (iniciado como `False`) e `_lock` (`threading.Lock()`).
  - Expõe `start()`, `stop()` e a propriedade `resolution`, mantendo compatibilidade com o brick `VideoObjectDetection`.
  - **`capture()`**: Quando `pausada` está ativa, aguarda `0.2 s` (`time.sleep(0.2)`) para evitar laço de espera ocupado (*busy-wait*) e retorna `None`. Caso contrário, adquire `_lock`, revalida `pausada` e delega a captura para `self._camera.capture()`.
  - **`alternar_pausa() -> bool | None`**: Sob `_lock`, executa `self._camera.stop()` (ao pausar) ou `self._camera.start()` (ao retomar), atualizando `self.pausada` e retornando o novo estado booleano. Em caso de exceção, mantém `self.pausada` inalterado, registra `[ERRO]: Falha ao alternar o estado da camera` no console e via `servidor.enviar_log()`, e retorna `None` para que `web/servidor.py` notifique falha via `estado_camera_erro` sem emitir aprovação nem log de sucesso.
- Exporta a instância compartilhada `camera_deteccao = CameraPausavel(camera)`, utilizada por `visao/detector.py` e `web/servidor.py`.

---

### 4. Detecção, Associação Anatômica e Tracking (`visao/detector.py`)

O módulo [`python/visao/detector.py`](python/visao/detector.py) concentra o pipeline de inferência, validação geométrica, rastreamento temporal, captura de snapshot para calibração e emissão de coordenadas 3D:

#### Configuração do Brick de Visão
- Instancia `VideoObjectDetection` conectado a `camera=camera.camera_deteccao`, utilizando o modelo definido no `app.yaml`, com `debounce_sec=0`, `confidence=0.5` e `camera_preview=True` (expondo o stream de vídeo com as detecções na porta `4912`).
- O callback `operario_detectado(specs_frame, frame=None)` (registrado com `deteccao.on_detect_all`) descarta imediatamente o quadro se `frame == None` ou se `camera.camera_deteccao.pausada` for verdadeiro, impedindo o processamento de callbacks residuais durante a pausa.

#### Modelagem em Memória (`Operario`)
Cada operário identificado no quadro é representado pela dataclass:
```python
@dataclass
class Operario:
    box_xyxy_operario: tuple | None = None
    box_xyxy_capacete: tuple | None = None
    box_xyxy_colete: tuple | None = None
    id: int | None = None
    tem_colete: bool = False
    tem_capacete: bool = False
    risco_detectado: bool = False
    conf_pessoa: float | None = None
    conf_capacete: float | None = None
    conf_colete: float | None = None
```
*(As caixas `box_xyxy_capacete` e `box_xyxy_colete` são atribuídas exclusivamente ao `melhor_operario` vencedor após o encerramento do laço de avaliação de distância euclidiana, evitando associar EPIs a candidatos intermediários.)*

#### Regras Geométricas de Associação de EPIs
Para evitar que um capacete no chão ou na mão seja validado, ou que o EPI de um trabalhador seja atribuído a outro próximo, o sistema consulta os percentuais definidos em `python/config.py` e calcula zonas anatômicas proporcionais à altura do operário ($H = |y_2 - y_1|$):

1. **Capacete (`helmet`)**:
   - **Faixa de Validação Vertical (`config.CABECA`)**: padrão `(-0.15, 0.35)` $\rightarrow \left[y_1 - 0{,}15 \cdot H,\; y_1 + 0{,}35 \cdot H\right]$ (tolerância ligeiramente acima do topo da cabeça até a parte superior do tórax).
   - **Ponto de Atração Alvo (`config.TESTA_OPERARIO`)**: padrão `0.10` $\rightarrow y_{\text{alvo}} = y_1 + 0{,}10 \cdot H$ (altura da testa).
   - **Validação Horizontal**: $x_1 \le x_{\text{centro\_capacete}} \le x_2$.
2. **Colete Refletivo (`vest`)**:
   - **Faixa de Validação Vertical (`config.TRONCO`)**: padrão `(0.36, 0.80)` $\rightarrow \left[y_1 + 0{,}36 \cdot H,\; y_1 + 0{,}80 \cdot H\right]$ (região anatômica do tronco/abdômen).
   - **Ponto de Atração Alvo (`config.PEITO`)**: padrão `0.55` $\rightarrow y_{\text{alvo}} = y_1 + 0{,}55 \cdot H$ (centro do peito).
   - **Validação Horizontal**: $x_1 \le x_{\text{centro\_colete}} \le x_2$.

Havendo múltiplos operários compatíveis, o EPI é atribuído àquele que apresentar a menor distância euclidiana entre o centro do EPI $(x_{\text{EPI}}, y_{\text{EPI}})$ e o ponto de atração alvo $(x_{\text{operario}}, y_{\text{alvo}})$, com $x_{\text{operario}} = \frac{x_1 + x_2}{2}$:

$$
d = \sqrt{(x_{\text{EPI}} - x_{\text{operario}})^2 + (y_{\text{EPI}} - y_{\text{alvo}})^2}
$$

#### Fiscalização de Área de Risco
A função `verificar_area_risco(box_risco, box_pessoa)` determina se o centroide da caixa do operário $\left(\frac{px_1 + px_2}{2}, \frac{py_1 + py_2}{2}\right)$ está geometricamente contido dentro dos limites do retângulo demarcado pelo operador:

$$
rx_1 \le \text{centro}_x \le rx_2 \quad \land \quad ry_1 \le \text{centro}_y \le ry_2
$$

#### Logs Periódicos (`analisar_seguranca`)
- Emite logs em tempo real via `servidor.enviar_log()` respeitando o intervalo mínimo `TEMPO_ESPERA = 5` segundos (`abs(tempo_passado - tempo_atual) > 5`), evitando inundar o console do navegador.
- Diferentemente de `filtrar_salvamento`, avalia cada condição com `if`s independentes: um operário em área de risco e sem capacete/colete gera múltiplos `[ALERTA]` simultâneos no mesmo lote.

#### Classificação Centralizada e Salvamento (`classificar_operario` & `filtrar_salvamento`)
A função pura `classificar_operario(operario) -> str` centraliza a ordem de prioridade de segurança (reaproveitada tanto para o infrator principal quanto para cada operário serializado no contexto do quadro):
1. `risco_detectado == True` $\rightarrow$ `"Operario na area de risco"`
2. `tem_colete == False` e `tem_capacete == True` $\rightarrow$ `"Sem colete"`
3. `tem_colete == True` e `tem_capacete == False` $\rightarrow$ `"Sem capacete"`
4. `tem_colete == False` e `tem_capacete == False` $\rightarrow$ `"Sem capacete e colete"`
5. Caso contrário $\rightarrow$ `"Operario seguro"`

Em `filtrar_salvamento(operario, lista_operarios, frame) -> bool`:
- Se `classificar_operario(operario) == "Operario seguro"`, retorna `False` imediatamente sem montar payload nem gravar no banco.
- Para qualquer infração/risco, monta `lista_frame` percorrendo todos os operários presentes no mesmo quadro (`box_pessoa`, `box_capacete`, `box_colete`, confianças, `tipo_infracao` individual e `"principal": (op is operario)`), empacota a tupla `dados_deteccao` de 6 itens em uma única chamada a `banco.salvar_ocorrencias(status_operario, dados_deteccao)` e retorna diretamente o booleano de confirmação do banco.

#### Algoritmo de Tracking e Cooldown (`rastrear_operarios`)
- **Associação de Centroides**: Associa cada caixa detectada no quadro atual ao primeiro ID ainda não utilizado neste frame em `dados_operarios` cuja distância euclidiana seja estritamente menor que `DISTANCIA_MAXIMA = 110` pixels. Se nenhum ID atender ao critério, cria um novo ID sequencial (`proximo_id`).
- **Descarte por Ausência**: Remove operários do rastreamento cuja última detecção tenha ocorrido há mais de 20 segundos ($|t_{\text{visto}} - t_{\text{atual}}| > 20\text{ s}$).
- **Intervalo de Persistência (Cooldown)**:
  - No primeiro evento do indivíduo (`ultimo_salvamento == 0`), chama `filtrar_salvamento(operario, lista_operarios, frame)`; se retornar `True` (isto é, se o operário estiver em não conformidade/risco **e** `banco.salvar_ocorrencias` confirmar gravação do JPEG e `INSERT` no SQLite), registra o timestamp atual e imprime `dados_operarios` em `stdout`.
  - Para detecções subsequentes do mesmo indivíduo, chama `filtrar_salvamento` novamente apenas após decorridos mais de 20 segundos ($|t_{\text{ultimo}} - t_{\text{atual}}| > 20\text{ s}$), atualizando `ultimo_salvamento` somente quando a persistência retornar `True` (evitando consumir o cooldown caso o pendrive esteja desmontado ou ocorra erro de gravação).

#### Envio de Telemetria 3D e Snapshot de Calibração
- **`enviar_dados_3d(lista_operarios)`**: Executada após `rastrear_operarios` (utilizando o `operario.id` atribuído). Caso `homografia.matriz_atual` esteja carregada, projeta o ponto central da **base** (pés) de cada operário `((x1 + x2) / 2, y2)` para coordenadas em metros `(x, z)` arredondadas para 2 casas decimais (ignorando projeções que retornem `None`) e envia a lista via `servidor.enviar_operarios_3d()`. Quando nenhuma `person` é detectada no quadro, `organizar_dado` retorna antecipadamente sem emitir `operarios_3d`.
- **`capturar_imagem()`**: Obtém o quadro atual de `camera.camera_deteccao.capture()` e o comprime em JPEG (`quality=85`) via `compress_to_jpeg`, retornando os bytes da imagem (ou `None` se a câmera estiver pausada ou indisponível).

---

### 5. Homografia e Projeção 3D (`visao/homografia.py`)

O módulo [`python/visao/homografia.py`](python/visao/homografia.py) implementa a transformação projetiva 2D (plano da imagem em pixels) $\rightarrow$ 2D (plano do chão em metros no espaço $XZ$ do Three.js) utilizando **NumPy**, sem depender de OpenCV:

- **Cálculo da Matriz de Homografia (`calibrar`)**:
  - Exige no mínimo 4 pares de pontos correspondentes (`cordenadas_foto` e `cordenadas_chao`).
  - Monta o sistema linear homogêneo $A h = 0$ (método *Direct Linear Transform* — **DLT**, matriz `float64` de dimensão $8 \times 9$ para 4 pontos) e resolve via decomposição em valores singulares (`np.linalg.svd(A)`), extraindo a última linha de $V^T$ remodelada em $H_{3\times 3}$.
  - Normaliza a matriz dividindo por $H_{2,2}$ desde que $|H_{2,2}| > 10^{-9}$; caso contrário (ou em `np.linalg.LinAlgError`), retorna `None`.
- **Mapeamento de Cantos**: Em `salvar_calibracao` e `carregar_calibracao`, os 4 pontos marcados na imagem são associados sequencialmente aos cantos do retângulo real:

  $$
  ((0, 0),\; (\text{largura}, 0),\; (\text{largura}, \text{comprimento}),\; (0, \text{comprimento}))
  $$

- **Projeção `pixel_para_metro(matriz, base_operario)`**:
  - Calcula $[x', z', w]^T = H \cdot [b_x, b_y, 1]^T$.
  - Se $|w| < 10^{-9}$, descarta o ponto retornando `None`; caso contrário, retorna $(x'/w,\; z'/w)$ em metros.
- **Persistência em Pendrive (`<CAMINHO_PENDRIVE>/dados.json`)**:
  - `salvar_calibracao(pontos_foto, largura, comprimento)` valida a matriz calculada e a montagem do pendrive via `pendrive.verificar_pendrive(config.CAMINHO_PENDRIVE)`, atualiza o estado em memória (`matriz_atual`, `largura_atual`, `comprimento_atual`, `pontos_foto_atual`) **antes** de gravar o JSON e escreve o arquivo *(se ocorrer `OSError` na escrita, retorna `False`, mas mantém a nova calibração em memória até reiniciar)*.
  - `carregar_calibracao()` é executada automaticamente no arranque (`main.py`), verificando diretamente `os.path.isfile(CAMINHO_ARQUIVO)` e reconstruindo `matriz_atual` (convertendo `pontos_foto` com `tuple(...)`).

---

### 6. Autenticação e Segurança Criptográfica (`web/seguranca.py` & `config.py`)

O módulo [`python/web/seguranca.py`](python/web/seguranca.py) protege tanto o desbloqueio inicial do painel quanto a pausa/retomada da câmera, sem armazenar senhas em texto puro no dispositivo:

- **Credenciais Pré-derivadas**: O arquivo não versionado `python/config.py` armazena diretamente `SALT_SALVO` (`bytes`) e `HASH_SALVO` (`bytes`), gerados previamente com `scrypt`.
- **Derivação de Chave na Verificação**: A cada chamada de `validar_senha(senha_digitada: str) -> bool`, o hash da tentativa é derivado com `hashlib.scrypt`:
  ```python
  hash_tentativa = hashlib.scrypt(
      senha_digitada.encode('utf-8'),
      salt=salt_base_bytes,
      n=16384, r=8, p=1
  )
  ```
  - $n = 16384$: Custo de CPU e memória que dificulta ataques de força bruta por hardware dedicado (FPGA/ASIC).
  - $r = 8$: Tamanho de bloco de memória sequencial.
  - $p = 1$: Fator de paralelização.
- **Comparação em Tempo Constante**: A comparação utiliza `secrets.compare_digest(hash_tentativa, hash_salvo)`, mitigando ataques de canal lateral por tempo (*timing attacks*).

---

### 7. Servidor de Aplicação e Barramento em Tempo Real (`web/servidor.py`)

O módulo [`python/web/servidor.py`](python/web/servidor.py) instancia o brick `WebUI` do Arduino e conecta a interface web aos demais módulos via Socket.IO (WebSockets) e FastAPI (HTTP REST):

- **Isolamento nas Respostas de Autenticação e Feedback**: Os eventos `liberado`, `rejeitado`, `estado_camera_negada`, `estado_camera_erro` e `dados_salvos` são enviados exclusivamente para a sala do socket solicitante (`room=cliente`), evitando desbloquear, fechar modais ou exibir notificações em sessões de outros dispositivos.
- **Sincronização Global de Estado**: Atualizações operacionais (`estado_camera_aprovado`, `estado_camera`, `box_risco`, `calibracao_3d`, `operarios_3d` e `log_deteccao`) são transmitidas em broadcast aos clientes conectados, mantendo múltiplas abas/estações sincronizadas.
- **Estado Compartilhado da Área de Risco**: Mantém as variáveis de módulo `box_risco` e `risco`, lidas a cada quadro pelo `visao/detector.py`.
- **Orquestração de Pausa, Calibração e Telemetria**:
  - `alternar_pausa(cliente, data)`: valida senha via `scrypt`, invoca `camera.camera_deteccao.alternar_pausa()` e, caso retorne `None`, emite `estado_camera_erro` (`room=cliente`) e aborta sem emitir aprovação ou log `[SUCESSO]`. Caso contrário, emite `estado_camera_aprovado` com `{"estado": troca_estado}` e registra `[SUCESSO]: Camera pausada` ou `Camera retomada`.
  - `retornar_estado_camera()`: consulta `camera.camera_deteccao.pausada` e emite `estado_camera` para sincronização inicial silenciosa.
  - `salvar_calibracao(cliente, data)`: persiste a homografia em `visao/homografia.py`, emite log `[SUCESSO]`/`[ERRO]` e devolve confirmação explícita `dados_salvos` (`{"sucesso": bool}`, `room=cliente`) para o frontend.
  - Expõe `GET /foto_calibrar` (retornando HTTP `503` quando não há quadro disponível) e `GET /telemetria_placa` apontando para `sistema/telemetria.py`.
- **Distribuição de Logs**: Centraliza a emissão de mensagens operacionais para o console do navegador por meio de `enviar_log(mensagem)`.

---

### 8. Persistência e Agregação de Ocorrências (`sistema/banco.py`)

O módulo [`python/sistema/banco.py`](python/sistema/banco.py) gerencia o banco SQLite, o armazenamento de imagens no pendrive e o cálculo dos indicadores do dashboard:

- **Validação de Montagem do Pendrive**: A cada salvamento (`salvar_ocorrencias(...) -> bool`), verifica se o pendrive está montado via `pendrive.verificar_pendrive(config.CAMINHO_PENDRIVE)` e garante a existência da tabela com `inicializar_banco()`. Caso falhe, emite alerta e retorna `False` para evitar consumir o armazenamento interno da placa ou acionar o cooldown indevidamente.
- **Gravação Transacional de Imagens + JSON do Frame (`deteccoes_frame`)**:
  - Serializa `lista_frame` com `json.dumps(...)` e grava os bytes JPEG originais (sem marcações nos pixels) em `<CAMINHO_PENDRIVE>/evidencias/` dentro de `try/except OSError` (retornando `False` e logando `[ERRO]: Falha ao abrir o arquivo para gravar a imagem` em caso de erro de I/O), com nomenclatura:
    `foto_{timestamp_unix}_{tipo_infracao}_{posicao_operario}.jpg`
  - Insere o registro no SQLite (incluindo `deteccoes_frame`) e só emite `[SUCESSO]: Imagem salva!` após `conexao.commit()`, retornando `True`.
  - Em caso de `sqlite3.Error`, executa **rollback físico** removendo o JPEG recém-gravado (`os.remove` se existir), emite `[AVISO]: Deletando imagem capturada do sistema` e retorna `False`, impedindo arquivos órfãos no pendrive.
- **Leitura e Desserialização Segura (`dados_ocorrencias`)**: Converte `caminho_foto` para apenas o nome do arquivo (`os.path.basename`) e desserializa `deteccoes_frame` via `json.loads(...)` com fallback seguro para `[]` quando nulo ou em `(json.JSONDecodeError, TypeError)`.
- **Sanitização na Leitura e Exclusão de Fotos**: Tanto a rota `GET /foto/{nome_foto}` (`pegar_foto`) quanto `DELETE /excluir_ocorrencias` (`excluir_ocorrencias`) aplicam `os.path.basename(...)` sobre o nome do arquivo antes de combiná-lo com `PASTA_FOTOS`, bloqueando travessia de diretório (*directory traversal*).
- **Motor de Agregação de KPIs**: `calcular_dados_dashboard()` contabiliza em memória o total de observações, a distribuição quantitativa por tipo (`collections.Counter`), as taxas percentuais arredondadas para 1 casa decimal e a lista completa de eventos ordenada por `id DESC`.

---

### 9. Telemetria de Hardware e Monitoramento USB (`sistema/telemetria.py` & `sistema/pendrive.py`)

Os módulos [`python/sistema/pendrive.py`](python/sistema/pendrive.py) e [`python/sistema/telemetria.py`](python/sistema/telemetria.py) centralizam a verificação do armazenamento USB e o monitoramento em tempo real da saúde da placa **Arduino UNO Q**:

- **Verificação Centralizada do Pendrive (`pendrive.py`)**: Expõe `verificar_pendrive(caminho_pendrive: str) -> bool` encapsulando `os.path.ismount(caminho_pendrive)`, reutilizada por `banco.py`, `homografia.py` e `telemetria.py`.
- **Leitura Térmica Otimizada via `sysfs` (`mapear_sensores_cpu` & `obter_temp_cpu`)**:
  - Em benchmarks realizados diretamente no hardware da UNO Q (SoC Qualcomm QRB2210), `psutil.sensors_temperatures()` bloqueava por **~5 segundos** devido à varredura de sensores secundários (como o driver Wi-Fi `ath10k_hwmon`).
  - Para eliminar esse gargalo (reduzindo a leitura para **< 2 ms**), `mapear_sensores_cpu()` é executada **uma única vez na inicialização** (`main.py`), limpa `CAMINHO_SENSORES` (garantindo idempotência) e varre `/sys/class/thermal/thermal_zone*/type` procurando dinamicamente os clusters de CPU definidos em `SENSORES_CPU = ("cpuss0-thermal", "cpuss1-thermal")`, armazenando apenas os caminhos diretos dos respectivos arquivos `temp` (sem depender de índices fixos de `thermal_zone` entre reinicializações).
  - A cada consulta, `obter_temp_cpu()` lê apenas esses arquivos, converte miligraus Celsius (`float(...) / 1000.0`), trata `(OSError, ValueError)` e retorna `round(max(temp_sensores), 1)` (ou `None` caso nenhum sensor esteja disponível).
- **Métricas de CPU, RAM e Armazenamento USB**:
  - **Aquecimento inicial**: chama `psutil.cpu_percent(interval=None)` na carga do módulo para descartar a primeira leitura ruidosa (`0.0%`).
  - **`obter_uso_cpu()`**: retorna o uso percentual instantâneo não bloqueante da CPU (`round(..., 1)`).
  - **`obter_ram()`**: utiliza `psutil.virtual_memory()` e retorna `(ram_usada, ram_total)` em GiB (`1024 ** 3`, 2 casas decimais).
  - **`obter_pendrive_livre()`**: valida a montagem com `pendrive.verificar_pendrive(config.CAMINHO_PENDRIVE)` e usa `psutil.disk_usage(...)` para retornar `(armazenamento_livre, armazenamento_total, True)` em GiB (ou `None` se desmontado/erro `OSError`).
- **Agregação (`coletar_telemetria`)**: consolida os 7 campos em um dicionário JSON servido pela rota `GET /telemetria_placa`.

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

Cada objeto dentro do array `deteccoes_frame` descreve um operário presente no quadro capturado, permitindo ao navegador renderizar as bounding boxes interativas preservando o JPEG original limpo:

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
    "principal": true
  }
]
```

- `box_pessoa` / `box_capacete` / `box_colete`: Coordenadas `[x1, y1, x2, y2]` em pixels na resolução original da câmera (`null` quando o EPI não está associado).
- `tipo_infracao`: Status individual calculado por `classificar_operario()` (uma das 4 categorias de não conformidade/risco ou `"Operario seguro"`).
- `principal`: Booleano (`op is operario`) que identifica qual operário disparou a persistência daquela ocorrência para seleção inicial automática no modal da galeria.

### Arquivo de Calibração 3D (`dados.json`)

Persistido em `/app/pendrive/dados.json` (via `config.CAMINHO_PENDRIVE`) pelo módulo `visao/homografia.py`:

```json
{
  "pontos_foto": [[210, 215], [510, 210], [600, 405], [120, 410]],
  "largura": 4.0,
  "comprimento": 3.0
}
```

- `pontos_foto`: Lista com os 4 pontos `[x, y]` na resolução real da imagem entregue pela câmera (`naturalWidth × naturalHeight`, configurada em `640×480` em `camera.py`), mapeados na ordem `(0, 0)`, `(largura, 0)`, `(largura, comprimento)`, `(0, comprimento)`.
- `largura` / `comprimento`: Dimensões reais do retângulo demarcado, em metros.

---

## 💻 Interface do Usuário (Frontend SPA)

A interface web foi projetada como uma Single Page Application moderna, responsiva e de alto contraste, desenvolvida em Vanilla JavaScript modular (ES6 Modules divididos em `core/`, `componentes/`, `telas/` e `utils/`) e CSS modular orquestrado por **CSS Cascade Layers** (`@layer global, telas` em [`assets/css/style.css`](assets/css/style.css), importando 7 folhas de estilo dedicadas por componente/tela), sem empacotadores externos (*bundlers*) e com todas as bibliotecas hospedadas localmente em `assets/libs/`.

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
│  ao Vivo  ││Analít. ││  de    ││   3D   │  │    Telemetria    │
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
   - Bloqueio inicial compulsório ao carregar a aplicação (a barra lateral permanece oculta via CSS `:has()`).
   - Suporte à submissão via botão ou tecla `Enter`, remoção de espaços nas extremidades (`.trim()`) e limpeza automática do campo de senha ao enviar.
   - Mensagem flutuante de erro `#mensagem-erro` (`"Senha incorreta, tente novamente"`): `2,0 s` para validação local de campo vazio e `2,5 s` para resposta `rejeitado` do servidor.
2. **Barra Lateral de Navegação (`#barra-lateral`)**:
   - Barra fixa à esquerda (`82 px` de largura) com tooltips ao passar o mouse ou focar, indicador visual azul-ciano para a tela ativa (incluindo destaque em `#modelo-3d` durante a calibração), botão de **Telemetria da Placa** (`#botao-telemetria`) no rodapé e botão vermelho de bloqueio rápido (`#bloquear`).
   - Em telas $\le 820\text{ px}$, converte-se automaticamente em barra horizontal fixa na parte inferior.
3. **Painel Flutuante de Telemetria da Placa (`componentes/telemetria_placa.js` & `telemetria_placa.css`)**:
   - Acionado ao passar o mouse (`mouseenter` / `mouseleave`) sobre `#container-telemetria` na barra lateral, utilizando uma ponte invisível em CSS (`::after`) para manter o foco ao mover o cursor até o painel (em telas $\le 820\text{ px}$, abre centralizado acima da barra inferior).
   - Exibe moldura azul luminosa animada (`girarBordaAzul`), indicador pulsante de status (`.telemetria-status`) e dois blocos de leitura: **Arduino UNO Q** (`#uso-cpu`, `#temp-cpu`, `#uso-ram` / `#total-ram`) e **Pendrive** (`#pendrive-montado`, `#total-pendrive`, `#livre-pendrive`).
   - Executa busca imediata na abertura e inicia polling de **`1000 ms`** (`setInterval`) ativo **somente enquanto o painel está aberto** (`clearInterval` no `mouseleave`), protegido pela flag `buscandoDados` para evitar requisições sobrepostas a `GET /telemetria_placa`. Exibe `--` para métricas nulas ou pendrive desconectado.
4. **Tela da Câmera ao Vivo (`telas/camera/tela_camera.js` & `telas/camera/tela_canvas.js`)**:
   - `<iframe>` integrado apontando para `http://${ipUnoq}:4912/embed`.
   - Canvas transparente `#area-risco` (`width="640" height="480"` no HTML, exibido dentro do contêiner `.video-container` de `640×480` px — em telas $\le 820\text{ px}$ ou janelas reduzidas, redimensionado responsivamente com `width: 100%; max-width: 640px; aspect-ratio: 640 / 480`) para desenhar retângulos com o mouse (`mousedown`, `mousemove`, `mouseup`). A função `getMousePos(e)` converte as coordenadas CSS (`getBoundingClientRect()`) para a resolução intrínseca do canvas multiplicando por `canvas.width / rect.width` e `canvas.height / rect.height`, mantendo precisão `640×480` mesmo em viewports reduzidos. Arrastos menores que `5 px` em largura ou altura são ignorados e limpam apenas o canvas local (sem emitir `limpar_box_risco`).
   - Feedback visual do retângulo em **vermelho translúcido** (`rgba(255, 0, 0, 0.2)` com borda `#ff0000` de `2 px`).
   - Sincronização automática ao carregar a página (`DOMContentLoaded` em `app.js`) solicitando `retornar_box_risco` e `retornar_estado_camera`.
   - Botão `#limpar-box` para apagar a área demarcada.
   - **Controle Autenticado de Pausa/Retomada (`#controle-camera`)**:
     - Botão laranja (`.botao-alerta`) cujo rótulo alterna entre `"Pausar câmera"` e `"Retomar câmera"` (iniciando como `"Pausar Câmera"` no HTML), com ícone triangular de *play* (fixo nos dois estados) aplicado via máscara SVG inline no pseudo-elemento CSS `::before` para não ser removido ao atualizar `textContent`.
     - Ao clicar, abre o modal `#campo-senha-camera` (*Controle de Monitoramento*) com campo `#caixa-senha-camera` (aplica `.trim()` e aceita tecla `Enter` via listener `keydown` em `#campo-senha-camera`), botões **Cancelar** (`#cancelar-senha`) e **Confirmar** (`#confirmar-senha`). Se enviado vazio, fecha o modal localmente sem consultar o servidor e exibe `"Acesso negado"`.
     - Quando pausada, exibe no topo da tela da câmera o banner fixo laranja pulsante `#mensagem-monitoramento` (`MONITORAMENTO PAUSADO`). *(Por estar dentro de `<section id="video-camera">`, fica visível apenas nessa tela.)*
     - Recebe `estado_camera` (sincronização inicial) para atualizar o botão e o banner silenciosamente sem exibir toast; recebe `estado_camera_aprovado` para fechar o modal, atualizar botão/banner diretamente com `dados.estado` e exibir `"Operação executada com sucesso"`; recebe `estado_camera_negada` (`"Acesso negado"`) ou `estado_camera_erro` (`"Falha ao trocar estado da câmera"`) para fechar o modal com feedback adequado.
     - Exibe balão flutuante `#mensagem-camera` por `2,0 s` (também interno a `#video-camera`, deslocado de `top: 28px` para `top: 96px` quando o banner de pausa está ativo).
   - Console lateral de logs (`#logs` / `#mostrar-logs`) com rolagem e botão `#limpar-logs`.
5. **Monitoramento Espacial 3D (`telas/3d/tela_3d.js`)**:
   - Renderizado em `#container-3d` com **Three.js** (`WebGLRenderer` com `antialias: true`) e `OrbitControls` (`enableDamping = true`) 100% offline, dentro de moldura com borda azul luminosa animada no hover (`.moldura-animada`). A cena é inicializada apenas uma vez (flag `renderizado`), sem recriação ao alternar abas.
   - Sempre que aberta, solicita `retornar_calibracao` ao backend. Na ausência de calibração salva, inicia com piso padrão de **4 × 3 m** (`#2a2f3a`, centrado em `(2, 0, 1.5)`) e grade `GridHelper(10, 10)` na origem `(0, 0, 0)`. Ao receber `calibracao_3d`, redimensiona e reposiciona o piso em `(largura/2, 0, comprimento/2)`, centraliza `controles.target` nesse mesmo ponto e recria a grade com `GridHelper(tamanho, Math.round(tamanho))` em `(largura/2, 0.01, comprimento/2)`, onde `tamanho = max(largura, comprimento)`.
   - Iluminação composta por `AmbientLight` (`0.6`) e `DirectionalLight` (`0.8` em `(5, 10, 7)`), câmera perspectiva (`FOV 60°`, `near = 0.1`, `far = 1000`) posicionada inicialmente em `(2, 5, 7)` e fundo `#121212`.
   - Cada operário recebido em `operarios_3d` é representado por um cilindro (`raio = 0,25 m`, `altura = 1,7 m`, 16 segmentos, centro em `y = 0,85 m`), interpolado suavemente (`fator 0.15` por frame) até `(alvoX, alvoZ)` e removido automaticamente após mais de **1,5 s** (`> 1500 ms`) sem atualização.
   - **Legenda e cores de status**:
     - **Conforme (`#00e676` — verde)**: com capacete e colete, fora da área de risco.
     - **Parcial (`#ffab00` — âmbar)**: apenas capacete ou apenas colete, fora da área de risco.
     - **Risco (`#ff1744` — vermelho)**: dentro da área de risco (`risco == true`) **ou** sem capacete e sem colete simultaneamente.
   - Botão `#calibrar-3d` (*Calibrar*) abre a tela de calibração e captura uma nova imagem de referência.
6. **Calibração do Espaço 3D (`telas/3d/calibrar_3d.js`)**:
   - Ao abrir (`iniciarCalibracao()`), executa `limparDados()` para zerar pontos anteriores, canvas e campos numéricos, e carrega um quadro atualizado da câmera em `#foto-calibracao` via `/foto_calibrar?t=<timestamp>` (evitando cache do navegador).
   - No `onload` unificado da imagem, exibe `#foto-calibracao` e ajusta o canvas sobreposto `#area-calibrar` às dimensões exibidas (`clientWidth × clientHeight`). Em `onerror` (câmera pausada/indisponível), oculta a imagem e exibe `"Ative a detecção para calibrar"` por `3,0 s`.
   - Permite marcar até **4 pontos** (círculos azuis `#0040ff`, raio `5 px`, borda `2 px`), convertendo cada clique para pixels da resolução real entregue pela câmera (`naturalWidth / rect.width`, `naturalHeight / rect.height`, arredondados com `Math.round`).
   - Campos numéricos `#largura` e `#comprimento` (`step="0.1"`, em metros), validando valores preenchidos e `> 0` e exatamente 4 pontos antes de emitir `dados_calibracao`.
   - Aguarda confirmação real do servidor via evento `dados_salvos` (`{"sucesso": bool}`): em caso de sucesso, limpa pontos e inputs (`limparDados()`) e exibe `"Sucesso, dados enviados!"`; em caso de falha (ex.: pendrive desmontado ou matriz inválida), preserva os pontos marcados e exibe `"Falha ao salvar dados!"`.
   - Feedback via balão flutuante `#mesagem-calibracao` por `2,5 s` e ações **Enviar** (`#enviar-calibracao`), **Limpar** (`#limpar-calibracao`) e **Voltar** (`#voltar-calibracao`, retornando a `#tela-3d`).
7. **Painel Analítico / Dashboard e Exportação de Relatórios (`telas/dashboard/tela_dashboard.js`, `exportar_csv.js` & `exportar_pdf.js`)**:
   - 4 Cartões de KPI: Total de Observações (`#kpi-total`), Tipos de Infração (`#kpi-tipos`), Infração Mais Comum (`#kpi-comum`, com tooltip da contagem) e Última Ocorrência (`#kpi-ultima`). Exibe `--` quando não há dados ou ocorre erro HTTP.
   - Gráfico de Rosca interativo (**Doughnut Chart**) via Chart.js v4.4.4 (`#grafico-conformidade`), exibindo os valores quantitativos de `resumo_conformidade` com paleta de 6 cores.
   - Tabela rolável (`#tabela-eventos`, altura máxima `380 px` com cabeçalho `sticky`, sem paginação) listando os eventos em ordem decrescente com **Data**, **Infração**, **Pos. X** (1 casa decimal), **Pos. Y** (1 casa decimal) e **Conf. Pessoa** (2 casas decimais).
   - Botões `#botao-atualizar-painel` (*Atualizar*) e `#exportar` (*Exportar*), que abre o modal centralizado `#modos-exportacao` (*Exportar Relatório*) com opções **Exportar CSV** (`#exportar-csv`), **Exportar PDF** (`#exportar-pdf`) e **Fechar** (`#cancelar-exportar`), além do toast flutuante `#mensagem-dashboard` (`2,0 s`) informando exportação, cancelamento ou banco vazio (`"Sem dados no banco"`).
   - **Exportação CSV (`exportar_csv.js`)**: montado em JavaScript puro sem bibliotecas externas, com bloco superior de indicadores (KPIs), linha em branco separadora e tabela completa de ocorrências separada por `;` com prefixo BOM UTF-8 (`\uFEFF`) para abertura correta de acentos no Microsoft Excel, baixado via `Blob` (`dados_dashboard.csv`) e limpo com `URL.revokeObjectURL`.
   - **Exportação PDF (`exportar_pdf.js`)**: gerado 100% offline em folha A4 (`portrait`, unidade `mm`) via **jsPDF** + **jsPDF-AutoTable** (`assets/libs/pdf/`), contendo título e carimbo `Gerado em <data/hora pt-BR>`, tabela de KPIs, captura do gráfico Chart.js em `80×80 mm` centralizado (`x = 65 mm`) — alternando instantaneamente a cor da legenda de `#e2e8f0` para `#1e293b` com `grafico.update("none")` durante `toBase64Image()` para garantir contraste no fundo branco — e tabela completa de ocorrências paginada automaticamente (`relatorio_dashboard.pdf`).
8. **Galeria de Evidências Fotográficas (`telas/galeria/tela_galeria.js`)**:
   - Grade responsiva de cartões (`#galeria-fotos`) com carregamento sob demanda (`loading="lazy"`) e mensagem de estado vazio via CSS quando não há registros.
   - Selo de câmera (`#camera`) no canto superior esquerdo e rodapé contendo `tipo_infracao` e `#id · data/hora`.
   - Botão `#botao-atualizar` (*Atualizar Fotos*).
9. **Modal de Detalhes da Ocorrência e Overlay Interativo (`telas/galeria/tela_galeria.js` & `telas/galeria/overlay_deteccoes.js`)**:
   - **Arquitetura de Palco em 3 Camadas**: envolve `#foto-ampliada` e `#overlay-deteccoes` em `.container-foto-ampliada` (moldura fixa com `display: flex` centralizando o conteúdo) $\rightarrow$ `.palco-foto-ampliada` (`position: relative; display: inline-flex`, abraçando exatamente as dimensões renderizadas da foto sem faixas de `object-fit: contain`) $\rightarrow$ `#overlay-deteccoes` (`position: absolute; inset: 0`).
   - **Caixas Interativas Multi-operário em `%`**: após o carregamento de `#foto-ampliada` (`onload` + verificação de cache `complete && naturalWidth > 0`), `renderizarDeteccoes(dado)` converte cada bounding box `[x1, y1, x2, y2]` para porcentagens sobre `naturalWidth × naturalHeight` (fallback `640×480`):
     - **Operários (`<button type="button" class="box-operario">`)**: clicáveis com etiqueta interna `.box-etiqueta` (`#1`, `#2`...), borda vermelha para infrações ou verde (`.seguro`) para `"Operario seguro"`, destaque `.selecionado` ao clicar e `z-index` inversamente proporcional à área relativa (`Math.max(1, Math.round((1 - areaRelativa) * 1000))`) para impedir que caixas maiores bloqueiem cliques em caixas menores sobrepostas.
     - **EPIs (`<div class="box-epi">`)**: caixas tracejadas não clicáveis (`pointer-events: none`) para capacete (`.box-capacete`, amarelo `#facc15`) e colete (`.box-colete`, azul-ciano).
   - **Inspeção Individual Dinâmica**: ao abrir, seleciona automaticamente o operário marcado com `principal: true` (ou o índice `0` como fallback). Clicar em qualquer caixa atualiza Data/Hora (`pt-BR`), status/infração (alternando o selo `#tipo-infracao` para verde com `.status-seguro` quando `"Operario seguro"`), centroide `Posição X`/`Y` calculado a partir de `box_pessoa` (1 casa decimal via `formatarCoord.js`) e as 3 barras dinâmicas de confiança. Ao fechar (`#fechar-dados-imagem` ou clique direto sobre área vazia de `#mostrar-dados-imagem`), limpa o overlay via `limparOverlay()`.
   - **Barras Dinâmicas de Confiança**: Exibe as pontuações de **Pessoa**, **Capacete** e **Colete** arredondadas com `Math.round(valor * 100)` (`--` e largura `0%` quando nulas), estilizadas por faixa percentual:
     - **Alta ($\ge 75\%$)**: Preenchimento verde (`.conf-alta`).
     - **Média ($\ge 50\%$)**: Preenchimento amarelo/âmbar (`.conf-media`).
     - **Baixa ($< 50\%$)**: Preenchimento vermelho (`.conf-baixa`).
   - **Diálogo Seguro de Exclusão**: Modal `#permissao-apagar` com confirmação expressa antes de enviar `DELETE /excluir_ocorrencias`. Exibe balão de status (`#mensagem-status-apagar`) por `2,5 s` (`status-sucesso` ou `status-erro`). O botão **Cancelar** fecha ambos os modais.

### Sprite de Ícones Vetoriais SVG

O arquivo [`assets/icones.svg`](assets/icones.svg) reúne **24 ícones vetoriais** nativos e leves, garantindo operação 100% offline sem fontes externas:

| Símbolo (`id`) | Aplicação no Sistema |
| :--- | :--- |
| `#escudo` | Tela de Bloqueio, marca no topo da barra lateral e título do Dashboard |
| `#camera` | Botão da câmera na barra lateral, título da Câmera ao Vivo, cabeçalho da imagem de calibração e cabeçalho/selos da Galeria |
| `#clipboard` | Cabeçalho do console de logs e KPI de Total de Observações |
| `#alerta` | Banner `MONITORAMENTO PAUSADO`, KPI de Tipos de Infração e ícone de aviso no modal de exclusão |
| `#tendencia` | KPI de Infração Mais Comum |
| `#relogio` | KPI de Última Ocorrência |
| `#grafico` | Cabeçalho do gráfico de conformidade e título da seção de detalhes do modal |
| `#tabela` | Cabeçalho da tabela de eventos recentes |
| `#mouse` | Instruções de demarcação de área de risco, navegação na cena 3D e marcação dos 4 pontos de calibração |
| `#limpar` | Limpar logs, limpar área de risco, limpar calibração, deletar e confirmar exclusão de ocorrência |
| `#cadeado` | Botão de bloqueio na barra lateral e ícone do modal de senha da câmera (`#campo-senha-camera`) |
| `#imagem` | Botão da Galeria na barra lateral e título da tela de Galeria |
| `#atualizar` | Botões de recarregar dados do Dashboard e da Galeria |
| `#voltar` | Botão de retorno da tela de Calibração 3D para a tela Modelo 3D |
| `#fechar` | Fechar modal de detalhes, cancelar exclusão e cancelar modal de senha da câmera |
| `#confere` | Botão Confirmar no modal de senha da câmera e indicador de sucesso ao apagar ocorrência |
| `#x` | Indicador visual de falha ao apagar ocorrência |
| `#dashboard` | Botão de acesso ao Painel Analítico na barra lateral |
| `#cubo-3d` | Botão de acesso ao Modelo 3D na barra lateral, título da tela e cabeçalho do ambiente 3D |
| `#calibrar` | Botão Calibrar na tela 3D, título da tela de Calibração e cabeçalho do painel de dimensões |
| `#enviar` | Botão Enviar calibração na tela `#tela-calibrar` |
| `#play` | Definido no sprite para controles de reprodução *(atualmente não referenciado no HTML ou JS; o botão `#controle-camera` aplica seu próprio ícone triangular de play via máscara SVG inline em `tela_camera.css`)* |
| `#placa` | Botão de telemetria na barra lateral (`#botao-telemetria`) e cabeçalho do painel flutuante `Telemetria do Sistema` |
| `#baixar` | Botão `Exportar` no Dashboard, ícone de destaque do modal `Exportar Relatório` e botões `Exportar CSV` / `Exportar PDF` |

---

## 📡 Protocolos de Comunicação e APIs

### Rotas HTTP REST (FastAPI)

Expostas por [`python/web/servidor.py`](python/web/servidor.py) (implementadas em `sistema/banco.py`, exceto `/foto_calibrar`, em `web/servidor.py` com captura em `visao/detector.py`, e `/telemetria_placa`, em `sistema/telemetria.py`):

| Método | Rota | Parâmetros | Tipo Retorno | Descrição |
| :---: | :--- | :--- | :---: | :--- |
| `GET` | `/foto/{nome_foto}` | `nome_foto` (path) | `image/jpeg` | Retorna a imagem do pendrive via `FileResponse`, protegida contra *path traversal* com `os.path.basename`. Se ausente, retorna HTTP `200` (`application/json`) com `"Foto não encontrada"`. |
| `GET` | `/listar_ocorrencias` | N/A | `application/json` | Retorna a lista completa de ocorrências do SQLite, ordenadas por `id DESC`, com `caminho_foto` reduzido ao nome do arquivo e `deteccoes_frame` desserializado como array JSON. |
| `GET` | `/foto_calibrar` | N/A | `image/jpeg` | Captura um quadro atual da câmera comprimido em JPEG (`quality=85`) para a tela de calibração 3D. Retorna HTTP `503` (corpo vazio) se a câmera estiver pausada, indisponível ou se a compressão falhar. |
| `GET` | `/dashboard_dados` | N/A | `application/json` | Retorna o compilado com total de observações, distribuição quantitativa, taxas percentuais e lista de eventos recentes. |
| `GET` | `/telemetria_placa` | N/A | `application/json` | Retorna métricas em tempo real da placa (uso e temperatura da CPU, RAM usada/total em GiB) e status/armazenamento livre e total do pendrive USB. |
| `DELETE` | `/excluir_ocorrencias` | `imagem_deletar` (query),<br>`id` (query) | `application/json` (`null`) | Remove o arquivo JPEG correspondente em `/app/pendrive/evidencias/` (protegido contra *path traversal* com `os.path.basename`, se existir) e exclui o registro pelo `id` no SQLite. Erros SQLite são capturados e logados, mantendo retorno `null` (HTTP `200`). |

#### Exemplo de Resposta: `GET /dashboard_dados`

*(A rota retorna todos os `total_observacoes` registros em `eventos_recentes`; abaixo o array está resumido ao evento mais recente para ilustração.)*
```json
{
  "total_observacoes": 4,
  "resumo_conformidade": {
    "Sem capacete": 2,
    "Sem colete": 1,
    "Operario na area de risco": 1
  },
  "taxa_conformidade": {
    "Sem capacete": 50.0,
    "Sem colete": 25.0,
    "Operario na area de risco": 25.0
  },
  "eventos_recentes": [
    {
      "id": 4,
      "timestamp": "2026-11-01T10:14:22",
      "tipo_infracao": "Sem capacete",
      "posicao_x": 215.0,
      "posicao_y": 252.5,
      "conf_pessoa": 0.92,
      "conf_capacete": null,
      "conf_colete": 0.88,
      "deteccoes_frame": [
        {
          "box_pessoa": [120, 85, 310, 420],
          "box_capacete": null,
          "box_colete": [145, 200, 285, 340],
          "conf_pessoa": 0.92,
          "conf_capacete": null,
          "conf_colete": 0.88,
          "tipo_infracao": "Sem capacete",
          "principal": true
        }
      ],
      "caminho_foto": "foto_1793528062_Sem capacete_(120, 85, 310, 420).jpg"
    }
  ]
}
```

#### Exemplo de Resposta: `GET /telemetria_placa`

```json
{
  "uso_cpu": 5.6,
  "temp_cpu": 43.1,
  "ram_usada": 0.75,
  "ram_total": 1.7,
  "pendrive_montado": true,
  "pendrive_livre": 14.62,
  "pendrive_total": 14.63
}
```
*(Quando o pendrive está desmontado, `pendrive_montado` retorna `false` e `pendrive_livre`/`pendrive_total` retornam `null`; caso os sensores térmicos não estejam acessíveis, `temp_cpu` retorna `null`.)*

---

### Mensageria WebSocket (`WebUI`)

Comunicação bidirecional baseada em Socket.IO gerenciada pelo [`python/web/servidor.py`](python/web/servidor.py) (8 eventos recebidos e 11 emitidos):

| Evento | Direção | Escopo | Payload | Descrição |
| :--- | :---: | :---: | :--- | :--- |
| `senha` | Cliente ➔ Servidor | — | `{"senha": "<string>"}` | Submete a senha da tela de bloqueio para validação via `scrypt`. |
| `liberado` | Servidor ➔ Cliente | `room=cliente` | `{}` | Autoriza a navegação para a tela da câmera apenas na sessão solicitante. |
| `rejeitado` | Servidor ➔ Cliente | `room=cliente` | `{}` | Indica senha inválida no login e exibe o alerta de erro. |
| `area_marcada` | Cliente ➔ Servidor | — | `{"x1": N, "y1": N, "x2": N, "y2": N}` | Define e ativa as coordenadas do retângulo de área de risco (sem broadcast automático). |
| `limpar_box_risco` | Cliente ➔ Servidor | — | `{}` | Desativa e limpa a área de risco (`box_risco = None`, `risco = False`, sem broadcast automático). |
| `retornar_box_risco` | Cliente ➔ Servidor | — | `{}` | Solicita as coordenadas atuais da área de risco ativa no backend. |
| `box_risco` | Servidor ➔ Cliente | Broadcast | `[x1, y1, x2, y2]` ou `null` | Retorna as coordenadas da área de risco para sincronização do canvas. |
| `alternar_estado_camera` | Cliente ➔ Servidor | — | `{"senha": "<string>"}` | Solicita pausa ou retomada da câmera/inferência mediante senha. |
| `estado_camera_aprovado` | Servidor ➔ Cliente | Broadcast | `{"estado": <bool>}` | Confirma a alternância bem-sucedida (`true` = pausada, `false` = ativa); o frontend fecha `#campo-senha-camera`, atualiza diretamente o botão `#controle-camera` e o banner `MONITORAMENTO PAUSADO` e exibe o toast `"Operação executada com sucesso"` por `2 s`. |
| `estado_camera_negada` | Servidor ➔ Cliente | `room=cliente` | `{}` | Indica senha inválida na tentativa de pausar/retomar a câmera. |
| `estado_camera_erro` | Servidor ➔ Cliente | `room=cliente` | `{}` | Notifica falha no hardware ao tentar pausar/retomar a câmera (`alternar_pausa()` retornou `None`); fecha `#campo-senha-camera` e exibe `"Falha ao trocar estado da câmera"` por `2 s`. |
| `retornar_estado_camera` | Cliente ➔ Servidor | — | `{}` | Solicita o estado atual de pausa da câmera (disparado no `DOMContentLoaded`). |
| `estado_camera` | Servidor ➔ Cliente | Broadcast | `{"estado": <bool>}` | Sincroniza silenciosamente o rótulo do botão `#controle-camera` e a exibição do banner `MONITORAMENTO PAUSADO` (sem disparar toast). |
| `dados_calibracao` | Cliente ➔ Servidor | — | `{"pontos_foto": [[x,y], ...], "largura": N, "comprimento": N}` | Envia os 4 pontos (na resolução real da imagem: `naturalWidth × naturalHeight`) e as dimensões reais em metros para cálculo e persistência da homografia. |
| `dados_salvos` | Servidor ➔ Cliente | `room=cliente` | `{"sucesso": <bool>}` | Confirma ao cliente solicitante se a calibração 3D foi gravada com sucesso no pendrive (limpando o formulário e exibindo `"Sucesso, dados enviados!"`) ou se falhou (preservando os pontos e exibindo `"Falha ao salvar dados!"`). |
| `retornar_calibracao` | Cliente ➔ Servidor | — | `{}` | Solicita a calibração 3D ativa em memória (disparado ao entrar em `#tela-3d`). Se não houver calibração salva, emite apenas log `[AVISO]` sem enviar `calibracao_3d`. |
| `calibracao_3d` | Servidor ➔ Cliente | Broadcast | `{"pontos_foto": [...], "largura": N, "comprimento": N}` | Retorna os parâmetros de calibração para redimensionar piso e grade no Three.js. |
| `operarios_3d` | Servidor ➔ Cliente | Broadcast | `[{"id": N, "x": N, "z": N, "tem_capacete": bool, "tem_colete": bool, "risco": bool}, ...]` | Transmite posições em metros (2 casas decimais) e status dos operários detectados quando a homografia está calibrada (emitido apenas em quadros com pelo menos uma `person`). |
| `log_deteccao` | Servidor ➔ Cliente | Broadcast | `<string de texto>` | Transmite mensagens de telemetria e avisos operacionais em tempo real. |

---

### Padronização dos Logs do Sistema

#### Logs transmitidos via WebSocket (`servidor.enviar_log()`)

*(Os eventos emitidos por `visao/detector.py`, `visao/camera.py` e `sistema/banco.py` também são impressos no `stdout` do backend; os de `web/servidor.py` são enviados apenas via WebSocket.)*

- `[OK]: Operario com todos os EPIs e seguro!`
- `[ALERTA]: Operario na posição (...) identificado sem colete!`
- `[ALERTA]: Operario na posição (...) identificado sem capacete!`
- `[ALERTA]: Operario na posição (...) está em área de risco!`
- `[SUCESSO]: Camera pausada`
- `[SUCESSO]: Camera retomada`
- `[ERRO]: Falha ao alternar o estado da camera`
- `[SUCESSO]: Pontos de configuração do 3D salvos`
- `[ERRO]: Falha ao salvar pontos de configuração do 3D`
- `[AVISO]: Sem configurações salvas para o 3D`
- `[SUCESSO]: Pendrive conectado`
- `[ERRO]: Pendrive não encontrado`
- `[ERRO]: Banco de dados não iniciado`
- `[BANCO]: Tabela de ocorrências pronta!`
- `[SUCESSO]: Imagem salva!`
- `[ERRO]: Falha ao abrir o arquivo para gravar a imagem`
- `[ERRO]: Falha no banco de dados | detalhes do erro: <mensagem>`
- `[AVISO]: Deletando imagem capturada do sistema`
- `[AVISO]: Não existe registros nesse caminho!`

#### Logs locais exclusivos do console do backend (`stdout`)

- `visao/homografia.py`:
  - `[SUCESSO]: Arquivo salvo` / `[SUCESSO]: Arquivo JSON carregado`
  - `[ERRO]: Matriz vazia`
  - `[ERRO]: Falha ao montar o pendrive`
  - `[ERRO]: Arquivo não encontrado` / `[ERRO]: Erro ao carregar o arquivo JSON` / `[ERRO]: Erro no arquivo:  <mensagem>`
  - Mensagem da exceção `np.linalg.LinAlgError` (caso a SVD falhe em `calibrar()`)
- `sistema/telemetria.py`:
  - `[ERRO]: Não foi possivel ler os arquivos do sistema`
  - `[ERRO]: Não foi possivel ler a temperatura`
  - `[ERRO]: Não foi possivel pegar os dados de armazenamento do pendrive`
- `visao/detector.py`: imprime o dicionário `dados_operarios` ao registrar/atualizar `ultimo_salvamento` em `rastrear_operarios()`.

---

## 🚀 Guia de Configuração e Execução

### Pré-requisitos

1. Placa **Arduino UNO Q** acessível na rede local pelo computador de desenvolvimento via protocolo **SSH**, alimentada por uma **fonte de 5V com no máximo 3A** para garantir estabilidade operacional (inferência neural + câmera USB + pendrive).
2. Software **Arduino App Lab** instalado e configurado com suporte aos bricks da plataforma.
3. Bibliotecas Python externas **NumPy** (utilizada em `python/visao/homografia.py`) e **psutil** (utilizada em `python/sistema/telemetria.py`), declaradas em [`python/requirements.txt`](python/requirements.txt) e instaladas automaticamente pelo contêiner Docker do Arduino App Lab.
4. Câmera USB compatível conectada à placa e mapeada como dispositivo de vídeo `/dev/video0` (índice `0`).
5. Pendrive USB formatado (FAT32 ou ext4) conectado à placa e montado no diretório do contêiner em `/app/pendrive` (armazena `seguranca.db`, `evidencias/` e `dados.json`).

### Configuração de Credenciais e Parâmetros

Por segurança, o arquivo `python/config.py` não é versionado pelo Git (incluso em `.gitignore`). Ele armazena o **hash e o salt `scrypt` em `bytes`** (nunca a senha em texto puro) e as **constantes anatômicas** de detecção:

1. Duplique o arquivo de exemplo [`python/config.example.py`](python/config.example.py) renomeando-o para `python/config.py`:
   ```bash
   cp python/config.example.py python/config.py
   ```
   *(Atenção: `config.example.py` contém strings descritivas como placeholders; substitua-as por valores reais em `bytes`, `tuple` e `float`.)*
2. Gere o `SALT_SALVO` (16 bytes aleatórios) e o `HASH_SALVO` em um terminal Python *(evite espaços no início ou no fim da senha, pois o frontend aplica `.trim()`)*:
   ```python
   import hashlib, os

   senha = "sua_senha_secreta_aqui"
   salt = os.urandom(16)
   hash_gerado = hashlib.scrypt(senha.encode("utf-8"), salt=salt, n=16384, r=8, p=1)

   print("SALT_SALVO =", repr(salt))
   print("HASH_SALVO =", repr(hash_gerado))
   ```
3. Preencha `python/config.py` com os valores gerados, os percentuais das regiões corporais e o caminho de montagem do pendrive:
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

1. Alimente a **Arduino UNO Q** com uma fonte de **5V / 3A (máximo)** e garanta que a placa esteja acessível na rede local.
2. Abra o **Arduino App Lab** e conecte-se à placa via protocolo **SSH**.
3. Importe ou abra a pasta do projeto `Projeto-TCC`.
4. Certifique-se de que o pendrive esteja montado no caminho definido em `CAMINHO_PENDRIVE` (padrão `/app/pendrive`).
5. Clique em **Run** no Arduino App Lab. O contêiner Docker instalará as dependências listadas em [`python/requirements.txt`](python/requirements.txt), carregará o modelo neural `ei-model-1127250-2`, inicializará a câmera, lerá `dados.json` (se existir), mapeará os sensores térmicos da CPU (`telemetria.mapear_sensores_cpu()`) e subirá o servidor web.
6. Abra o navegador no endereço IP local informado pelo Arduino App Lab (geralmente `http://<ip-da-placa>:7000`).
7. Digite a senha correspondente ao hash configurado em `python/config.py` para desbloquear o painel.

### Calibrando o Espaço 3D

1. Certifique-se de que a **câmera esteja ativa (não pausada)** e de que o **pendrive esteja montado** em `/app/pendrive`. Caso a câmera esteja pausada, a rota `/foto_calibrar` retornará HTTP `503`.
2. Na barra lateral, clique em **Modelo 3D** (`#modelo-3d`) e, em seguida, no botão **Calibrar** (`#calibrar-3d`).
3. Sobre a imagem de referência capturada, clique em **4 pontos no plano do chão** formando o perímetro do retângulo real na seguinte ordem sequencial (em relação à câmera inicial do Three.js):
   - **Ponto 1** $\rightarrow (0,\; 0)$ *(canto fundo-esquerdo)*
   - **Ponto 2** $\rightarrow (\text{largura},\; 0)$ *(canto fundo-direito)*
   - **Ponto 3** $\rightarrow (\text{largura},\; \text{comprimento})$ *(canto frontal-direito)*
   - **Ponto 4** $\rightarrow (0,\; \text{comprimento})$ *(canto frontal-esquerdo)*
4. Informe a **largura** e o **comprimento** reais da área demarcada (em metros, valores maiores que `0`) e clique em **Enviar**.
5. O backend calculará a matriz de homografia, gravará `/app/pendrive/dados.json` e responderá via `dados_salvos` confirmando o salvamento (limpando os pontos no toast de sucesso ou preservando-os em caso de erro). Clique em **Voltar** para recarregar `calibracao_3d` e visualizar a cena 3D atualizada em tempo real.

---

### Ajustes e Calibração de Parâmetros

Os principais parâmetros de captura, visão computacional, persistência e visualização 3D distribuem-se conforme a tabela abaixo:

| Parâmetro | Arquivo / Referência | Padrão | Descrição do Impacto |
| :--- | :--- | :---: | :--- |
| **Resolução de Captura** | [`python/visao/camera.py`](python/visao/camera.py) — `Camera(..., resolution=...)` | `(640, 480)` | Resolução de captura configurada para a câmera USB (unificada com `#area-risco`, `#area-calibrar` e `.video-container`). Pode ser reduzida para aumentar a taxa de quadros. |
| **Taxa de Quadros (FPS)** | [`python/visao/camera.py`](python/visao/camera.py) — `Camera(..., fps=...)` | `10` | Frequência de leitura da câmera USB. |
| **Tentativas de Reconexão** | [`python/visao/camera.py`](python/visao/camera.py) — `camera.first_connection_max_retries` | `1` | Limita as retentativas da `base_camera` ao retomar uma câmera desconectada (reduz o tempo de falha de ~3 min nas 10 tentativas padrão para resposta imediata). |
| **Espera em Pausa** | [`python/visao/camera.py`](python/visao/camera.py) — `CameraPausavel.capture` | `0.2` s | Intervalo de `time.sleep` enquanto a câmera está pausada para evitar *busy-wait*. |
| **Limiar de Confiança** | [`python/visao/detector.py`](python/visao/detector.py) — `VideoObjectDetection(..., confidence=...)` | `0.5` | Confiança mínima exigida das inferências YOLO (ajustar conforme iluminação e cenário). |
| **Intervalo de Logs** | [`python/visao/detector.py`](python/visao/detector.py) — `TEMPO_ESPERA` | `5` s | Intervalo mínimo entre emissões de logs de segurança via WebSocket. |
| **Distância de Tracking** | [`python/visao/detector.py`](python/visao/detector.py) — `DISTANCIA_MAXIMA` | `110` px | Distância euclidiana máxima (`< 110`) entre centroides para manter o mesmo ID entre quadros. |
| **Timeout de Operário** | [`python/visao/detector.py`](python/visao/detector.py) — `rastrear_operarios` | `20` s | Tempo de tolerância para expurgo de operários que deixaram o campo de visão. |
| **Cooldown de Salvamento** | [`python/visao/detector.py`](python/visao/detector.py) — `rastrear_operarios` | `20` s | Intervalo mínimo entre tentativas consecutivas de salvamento para o mesmo operário rastreado. |
| **Qualidade JPEG (Calibração)** | [`python/visao/detector.py`](python/visao/detector.py) — `capturar_imagem` (`quality`) | `85` | Qualidade de compressão da imagem servida por `GET /foto_calibrar`. |
| **Zonas Anatômicas** | `python/config.py` — `CABECA`, `TRONCO`, `TESTA_OPERARIO`, `PEITO` | `(-0.15, 0.35)`, `(0.36, 0.80)`, `0.10`, `0.55` | Frações verticais da caixa do operário usadas para validar e atrair capacetes e coletes. |
| **Caminho do Pendrive** | `python/config.py` — `CAMINHO_PENDRIVE` | `"/app/pendrive"` | Diretório de montagem da unidade USB utilizado por `banco.py`, `homografia.py` e `telemetria.py`. |
| **Sensores Térmicos da CPU** | [`python/sistema/telemetria.py`](python/sistema/telemetria.py) — `SENSORES_CPU` | `("cpuss0-thermal", "cpuss1-thermal")` | Nomes `type` monitorados em `/sys/class/thermal/thermal_zone*` para leitura rápida da temperatura do SoC. |
| **Polling da Telemetria** | [`assets/js/componentes/telemetria_placa.js`](assets/js/componentes/telemetria_placa.js) — `setInterval` | `1000` ms | Frequência de atualização de `GET /telemetria_placa` enquanto o popover de telemetria está aberto. |
| **Piso 3D Padrão** | [`assets/js/telas/3d/tela_3d.js`](assets/js/telas/3d/tela_3d.js) — `larguralReal`, `comprimentoReal` | `4 × 3` m | Dimensões iniciais da cena Three.js antes de carregar calibração (`chao.position` e `controles.target` iniciam fixos em `(2, 0, 1.5)`). |
| **Suavização 3D** | [`assets/js/telas/3d/tela_3d.js`](assets/js/telas/3d/tela_3d.js) — `animar` | `0.15` | Fator de interpolação linear aplicado por frame às coordenadas `x` e `z` dos cilindros. |
| **Expiração 3D** | [`assets/js/telas/3d/tela_3d.js`](assets/js/telas/3d/tela_3d.js) — `animar` | `1500` ms | Tempo sem atualização após o qual o cilindro do operário é removido da cena 3D. |

---

## 👥 Autoria e Créditos

Projeto desenvolvido como Trabalho de Conclusão de Curso (**TCC**) por:

- **Lucas Perine** ([GitHub](https://github.com/LucasPerine93))
- **Victor Rodrigues** ([GitHub](https://github.com/victorvrf))

**Foco da Pesquisa**: Aplicação prática de Inteligência Artificial, Edge Computing e Visão Computacional na mitigação de acidentes de trabalho e automação da fiscalização de conformidade em ambientes industriais de alto risco.
