from fastapi.responses import FileResponse

from web import servidor
from sistema import pendrive
import config

from collections import Counter
import sqlite3
import json
import time
import os

"""O docker coloca todos os apps na pasta "/app" 
    quando montar a unidade de disco, ela deve ser 
    montada na pasta do projeto mas acessada por "/app" """

CAMINHO_BANCO = os.path.join(config.CAMINHO_PENDRIVE, "seguranca.db")
PASTA_FOTOS = os.path.join(config.CAMINHO_PENDRIVE, "evidencias")

def inicializar_banco(caminho_banco: str) -> bool:
    """ Cria a conexão como None antes do try para não 
        dar erro fatal no finally 
        se a conexão não for estabelecida """
    
    conexao = None 
    try:
        conexao = sqlite3.connect(caminho_banco)
        cursor = conexao.cursor()

        cursor.execute("""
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
            )
        """)
        conexao.commit()
        mensagem = "[BANCO]: Tabela de ocorrências pronta!"
        print(mensagem)
        servidor.enviar_log(mensagem)
        return True
    
    except sqlite3.Error as e:
        mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
        print(mensagem)
        servidor.enviar_log(mensagem)
        return False
    
    finally:
        if conexao:
            conexao.close()

def salvar_ocorrencias(tipo_infracao: str, dados_ocorrencia):
    
    if not pendrive.verificar_pendrive(config.CAMINHO_PENDRIVE):
        servidor.enviar_log("[ERRO]: Pendrive não encontrado")
        return False

    if not inicializar_banco(CAMINHO_BANCO):
        servidor.enviar_log("[ERRO]: Banco de dados não iniciado")
        return False

    ( posicao_operario, 
      conf_pessoa, 
      conf_capacete, 
      conf_colete,
      lista_frame,
      frame ) = dados_ocorrencia

    servidor.enviar_log("[SUCESSO]: Pendrive conectado")

    nome_imagem = f"foto_{int(time.time())}_{tipo_infracao}_{posicao_operario}.jpg"
    dados_frame = json.dumps(lista_frame)
    caminho_salvar = os.path.join(PASTA_FOTOS, nome_imagem)

    """ 
        "wb" | w = como vai salvar a imagem (w: write) cria 
            um arquvo novo ou sobreescreve o antigo 
        "wb" | b = modo que o arquivo sera salvo (b: bytes) a 
            imagem (frame) ja são bytes e esses bytes vão ser salvos no banco
    """
    try:
        os.makedirs(PASTA_FOTOS, exist_ok=True)

        with open(caminho_salvar, "wb") as arquivo:
            arquivo.write(frame)

    except OSError:
        mensagem = "[ERRO]: Falha ao abrir o arquivo para gravar a imagem"
        print(mensagem)
        servidor.enviar_log(mensagem)
        return False
    
    conexao = None
    try:
        conexao = sqlite3.connect(CAMINHO_BANCO)
        cursor = conexao.cursor()

        sql = """
                INSERT INTO ocorrencias (timestamp, 
                                         tipo_infracao, 
                                         posicao_x, posicao_y, 
                                         conf_pessoa, 
                                         conf_capacete, 
                                         conf_colete, 
                                         deteccoes_frame,
                                         caminho_foto)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """

        px, py = (posicao_operario[0] + posicao_operario[2]) / 2, (posicao_operario[1] + posicao_operario[3]) / 2
        cursor.execute(sql, (time.strftime("%Y-%m-%dT%H:%M:%S"), tipo_infracao, px, py, conf_pessoa, conf_capacete, conf_colete, dados_frame, caminho_salvar))

        conexao.commit()

        mensagem = "[SUCESSO]: Imagem salva!"
        print(mensagem)
        servidor.enviar_log(mensagem)
        
    except sqlite3.Error as e:
        mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
        print(mensagem)
        servidor.enviar_log(mensagem)

        if os.path.exists(caminho_salvar):
            os.remove(caminho_salvar)

        mensagem = "[AVISO]: Deletando imagem capturada do sistema"
        print(mensagem)
        servidor.enviar_log(mensagem)
        
        return False

    finally:
        if conexao:
            conexao.close()

    return True

def pegar_foto(nome_foto: str):
    caminho_foto = os.path.join(PASTA_FOTOS, os.path.basename(nome_foto))
    if os.path.exists(caminho_foto):
        return FileResponse(caminho_foto, media_type="image/jpeg") # Envia a foto
        
    return "Foto não encontrada"

def dados_ocorrencias():
    conexao = None
    registros = []
    try:
        conexao = sqlite3.connect(CAMINHO_BANCO)

        # Ativa o mapeamento por nome da coluna
        # Acessa tanto pelo indice como pelo nome
        conexao.row_factory = sqlite3.Row
        cursor = conexao.cursor()

        requisicao = "SELECT id, " \
                     "timestamp, " \
                     "tipo_infracao, " \
                     "posicao_x, " \
                     "posicao_y, " \
                     "conf_pessoa, " \
                     "conf_capacete, " \
                     "conf_colete, " \
                     "deteccoes_frame, " \
                     "caminho_foto " \
                     "FROM ocorrencias " \
                     "ORDER BY id DESC"
        
        cursor.execute(requisicao)

        # Pega as linhas e converte para dicionarios 
        linhas = cursor.fetchall()
        for linha in linhas:
            registros.append(dict(linha))
        
        for foto in registros:
            """ Ao invés do caminho bruto da foto, pega só o nome do 
                arquivo para a interface web conseguir fazer o GET na
                função pegar foto """
            
            foto["caminho_foto"] = os.path.basename(foto["caminho_foto"])

            dados_frame = foto["deteccoes_frame"]
            if dados_frame:
                try:
                    foto["deteccoes_frame"] = json.loads(dados_frame)
                except (json.JSONDecodeError, TypeError):
                    foto["deteccoes_frame"] = []
            else:
                foto["deteccoes_frame"] = []

    except sqlite3.Error as e:
        mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
        print(mensagem)
        servidor.enviar_log(mensagem)
    
    finally:
        if conexao:
            conexao.close()
    return registros

def excluir_ocorrencias(imagem_deletar: str, id):
    """ O JS retorna o nome da foto, por conta da função 
        dados ocorrencia que está configurada para fornecer
        esse dado """

    # Cria o caminho completo para a foto
    caminho_ocorrencia = os.path.join(PASTA_FOTOS, os.path.basename(imagem_deletar))
    if caminho_ocorrencia and os.path.isfile(caminho_ocorrencia):
        os.remove(caminho_ocorrencia)

    else:
        mensagem = "[AVISO]: Não existe registros nesse caminho!"
        print(mensagem)
        servidor.enviar_log(mensagem)

    conexao = None
    try:
        conexao = sqlite3.connect(CAMINHO_BANCO)
        cursor = conexao.cursor()
        """ [id] se colocar só id o python entende como um 
            numero e não como um parametro para referenciar
            o id """

        cursor.execute("DELETE FROM ocorrencias WHERE id = ?", ([id]))

        conexao.commit()

    except sqlite3.Error as e:
        mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
        print(mensagem)
        servidor.enviar_log(mensagem)

    finally:
        if conexao:
            conexao.close()


def calcular_dados_dashboard():
    dados = dados_ocorrencias() # Pega os dados do banco
    dados_totais = len(dados) # Lê o tamnho da lista onde os dados estão

    if dados_totais == 0:
        return {
            "total_observacoes": 0,
            "resumo_conformidade": {},
            "taxa_conformidade": {},
            "eventos_recentes": []
        }

    tipos = []
    for dado in dados:
        tipos.append(dado["tipo_infracao"])

    contagem_tipos = dict(Counter(tipos))

    distribuicao_percentual = {}
    for ocorrencias, qnt in contagem_tipos.items():
        porcentagem = round((qnt / dados_totais) * 100, 1)
        distribuicao_percentual[ocorrencias] = porcentagem

    return {
        "total_observacoes": dados_totais,
        "resumo_conformidade": contagem_tipos,
        "taxa_conformidade": distribuicao_percentual,
        "eventos_recentes": dados
    }