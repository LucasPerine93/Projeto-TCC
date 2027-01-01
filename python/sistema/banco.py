from collections import Counter
from collections.abc import Callable
from datetime import datetime, timezone, timedelta
import sqlite3
import json
import time
import os
import shutil
import threading

class Banco:
    def __init__(
            self, 
            caminho_pendrive: str,
            log: Callable[[str], None],
            verificar_pendrive: Callable[[str], bool],
        ):

        self._caminho_pendrive = caminho_pendrive
        self._verificar_pendrive = verificar_pendrive
        self._log = log

        self._primeiro_aviso_pendrive = 0
        self._segundo_aviso_pendrive = 0
        self._terceiro_aviso_pendrive = 0
        self._quarto_aviso_pendrive = 0
        self._ultimo_aviso_banco = 0
        self._ultimo_aviso_arquivo = 0
        self._ultimo_aviso_pendrive_cheio = 0
        self._aviso_caminho = 0

        self._aviso_tabela_pronta = False
        self._aviso_pendrive_conectado = False

        self._PASTA_BANCO = os.path.join(self._caminho_pendrive, "confere", "banco")
        self._CAMINHO_BANCO = os.path.join(self._PASTA_BANCO, "seguranca.db")
        self._PASTA_FOTOS = os.path.join(self._PASTA_BANCO, "evidencias")

        self._bytes_mapeados = False
        self._bytes_ocupados = 0

        self._MAX_REGISTROS = 2000
        self._LOTE_REMOCAO = 10
        self._LIMITE_LIVRE_BYTES = 100 * 1024 ** 2
        self._COTA_MINIMA_BYTES = 20 * 1024 ** 2
        self._LIMITE_TENTATIVAS = 150

        self._FUSO_BR = timezone(timedelta(hours=-3))

        self._lock = threading.RLock()

    def _inicializar_banco(self) -> bool:
        """ 
            Cria a conexão como None antes do try para não 
            dar erro fatal no finally 
            se a conexão não for estabelecida
        """
        try:
            os.makedirs(self._PASTA_BANCO, exist_ok=True)
            os.makedirs(self._PASTA_FOTOS, exist_ok=True)
        except OSError:
            mensagem = "[ERRO]: Não foi possivel criar as pastas do banco"
            print(mensagem)
            self._log(mensagem)
            return False

        conexao = None 
        try:
            conexao = sqlite3.connect(self._CAMINHO_BANCO, timeout=10.0)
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
            if not self._aviso_tabela_pronta:
                mensagem = "[BANCO]: Tabela de ocorrências pronta!"
                print(mensagem)
                self._log(mensagem)
                self._aviso_tabela_pronta = True

            return True
        
        except sqlite3.Error as e:
            mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
            print(mensagem)
            self._log(mensagem)
            return False
        
        finally:
            if conexao:
                conexao.close()

    def salvar_ocorrencias(self, tipo_infracao: str, dados_ocorrencia):
        with self._lock:
        
            if not self._verificar_pendrive(self._caminho_pendrive):
                self._aviso_tabela_pronta = False
                self._aviso_pendrive_conectado = False
                self._bytes_mapeados = False
                self._bytes_ocupados = 0
                
                tempo_atual = time.time()
                if abs(self._primeiro_aviso_pendrive - tempo_atual) > 5:

                    mensagem = "[ERRO]: Pendrive não encontrado"
                    print(mensagem)
                    self._log(mensagem)
                    self._primeiro_aviso_pendrive = tempo_atual

                return False

            if not self._inicializar_banco():
                tempo_atual = time.time()
                if abs(self._ultimo_aviso_banco - tempo_atual) > 5:
                    mensagem = "[ERRO]: Banco de dados não iniciado"
                    print(mensagem)
                    self._log(mensagem)
                    self._ultimo_aviso_banco = tempo_atual

                return False

            if not self._bytes_mapeados:
                self._bytes_ocupados = self._calcular_tamanho_pasta(self._PASTA_BANCO)
                self._bytes_mapeados = True

            if self._contar_ocorrencias() >= self._MAX_REGISTROS:
                tempo_atual = time.time()
                if abs(self._segundo_aviso_pendrive - tempo_atual) > 5:
                    mensagem = "[AVISO]: O banco está cheio, removendo ocorrencias mais antigas"
                    print(mensagem)
                    self._log(mensagem)
                    self._segundo_aviso_pendrive = tempo_atual

                self._liberar_memoria(self._LOTE_REMOCAO)
                mensagem = "[AVISO]: Lote de 10 ocorrencias removido"
                print(mensagem)
                self._log(mensagem)

            if not self._verificar_pendrive_disponivel():
                falta_liberar = self._LIMITE_LIVRE_BYTES - shutil.disk_usage(self._caminho_pendrive).free
                bytes_cediveis = max(0, self._bytes_ocupados - self._COTA_MINIMA_BYTES)

                if bytes_cediveis < falta_liberar:
                    tempo_atual = time.time()
                    if abs(tempo_atual - self._terceiro_aviso_pendrive) > 5:
                        mensagem = "[ERRO]: O pendrive está lotado de arquivos externos, exclua os arquivos manualmente"
                        print(mensagem)
                        self._log(mensagem)
                        self._terceiro_aviso_pendrive = tempo_atual
                    return False

                i = 0
                while (i < self._LIMITE_TENTATIVAS) and not self._verificar_pendrive_disponivel() \
                    and (self._bytes_ocupados > self._COTA_MINIMA_BYTES):

                    i += 1
                    if not self._liberar_memoria(self._LOTE_REMOCAO):
                        break
                    
                if self._verificar_pendrive_disponivel():
                    mensagem = "[SUCESSO]: Armazenamento liberado"
                    print(mensagem)
                    self._log(mensagem)

                else:
                    tempo_atual = time.time()
                    if abs(tempo_atual - self._quarto_aviso_pendrive) > 5:
                        mensagem = "[ERRO]: O pendrive está lotado de arquivos externos, exclua os arquivos manualmente"
                        print(mensagem)
                        self._log(mensagem)
                        self._quarto_aviso_pendrive = tempo_atual
                    return False


            ( posicao_operario, 
            conf_pessoa, 
            conf_capacete, 
            conf_colete,
            lista_frame,
            frame ) = dados_ocorrencia

            if not self._aviso_pendrive_conectado:
                mensagem = "[SUCESSO]: Pendrive conectado"
                print(mensagem)
                self._log(mensagem)
                self._aviso_pendrive_conectado = True

            nome_imagem = f"foto_{int(time.time())}_{tipo_infracao}_{posicao_operario}.jpg"
            dados_frame = json.dumps(lista_frame)
            caminho_salvar = os.path.join(self._PASTA_FOTOS, nome_imagem)

            """ 
                "wb" | w = como vai salvar a imagem (w: write) cria 
                    um arquvo novo ou sobreescreve o antigo 
                "wb" | b = modo que o arquivo sera salvo (b: bytes) a 
                    imagem (frame) ja são bytes e esses bytes vão ser salvos no banco
            """
            try:
                os.makedirs(self._PASTA_FOTOS, exist_ok=True)

                with open(caminho_salvar, "wb") as arquivo:
                    arquivo.write(frame)
                    self._bytes_ocupados += len(frame)

            except OSError:
                tempo_atual = time.time()
                if abs(self._ultimo_aviso_arquivo - tempo_atual) > 5:
                    mensagem = "[ERRO]: Falha ao abrir o arquivo para gravar a imagem"
                    print(mensagem)
                    self._log(mensagem)
                    self._ultimo_aviso_arquivo = tempo_atual
                    
                return False
            
            conexao = None
            try:
                conexao = sqlite3.connect(self._CAMINHO_BANCO, timeout=10.0)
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
                cursor.execute(sql, (datetime.now(self._FUSO_BR).strftime("%Y-%m-%dT%H:%M:%S"), tipo_infracao, px, py, conf_pessoa, conf_capacete, conf_colete, dados_frame, caminho_salvar))

                conexao.commit()

                mensagem = "[SUCESSO]: Imagem salva!"
                print(mensagem)
                self._log(mensagem)
                
            except sqlite3.Error as e:
                mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
                print(mensagem)
                self._log(mensagem)

                if os.path.exists(caminho_salvar):
                    os.remove(caminho_salvar)
                    self._bytes_ocupados -= len(frame)

                mensagem = "[AVISO]: Deletando imagem capturada do sistema"
                print(mensagem)
                self._log(mensagem)
                
                return False

            finally:
                if conexao:
                    conexao.close()

        return True

    def pegar_foto(self, nome_foto: str):
        caminho_foto = os.path.join(self._PASTA_FOTOS, os.path.basename(nome_foto))
        if os.path.exists(caminho_foto):
            return caminho_foto
        return None

    def dados_ocorrencias(self):
        with self._lock:
            conexao = None
            registros = []
            try:
                conexao = sqlite3.connect(self._CAMINHO_BANCO, timeout=10.0)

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
                self._log(mensagem)
            
            finally:
                if conexao:
                    conexao.close()
        return registros

    def _contar_ocorrencias(self) -> int:
        conexao = None
        numero_ocorrencias = 0
        try:
            conexao = sqlite3.connect(self._CAMINHO_BANCO, timeout=10.0)
            cursor = conexao.cursor()

            requisicao = "SELECT COUNT(*) FROM ocorrencias"

            cursor.execute(requisicao)
            resultado = cursor.fetchone()
            numero_ocorrencias = resultado[0] if resultado else 0

        except sqlite3.Error as e:
            mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
            print(mensagem)
            self._log(mensagem)

        finally:
            if conexao:
                conexao.close()

        return numero_ocorrencias

    def _ids_antigos_banco(self, limite: int) -> tuple:
        conexao = None
        ids = []
        try:
            conexao = sqlite3.connect(self._CAMINHO_BANCO, timeout=10.0)

            conexao.row_factory = sqlite3.Row
            cursor = conexao.cursor()

            requisicao = """
                SELECT id, caminho_foto
                FROM ocorrencias
                ORDER BY id ASC
                LIMIT ?
            """

            cursor.execute(requisicao, ([limite]))
            linhas = cursor.fetchall()

            for linha in linhas:
                ids.append((linha["id"], linha["caminho_foto"]))

        except sqlite3.Error as e:
            mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
            print(mensagem)
            self._log(mensagem)

        finally:
            if conexao:
                conexao.close()
        return tuple(ids)
            
    def _verificar_pendrive_disponivel(self) -> bool:
        return shutil.disk_usage(self._caminho_pendrive).free >= self._LIMITE_LIVRE_BYTES

    def _liberar_memoria(self, limite) -> bool:

        ids_antigos = self._ids_antigos_banco(limite)
        if not ids_antigos:
            return False

        for id, caminho_arq in ids_antigos:
            self.excluir_ocorrencias(caminho_arq or "", id)

        return True

    def _calcular_tamanho_pasta(self, caminho: str) -> int:
        if not os.path.exists(caminho):
            return 0
        
        total = 0
        try:
            with os.scandir(caminho) as entradas:
                for entrada in entradas:
                    if entrada.is_file(follow_symlinks=False):
                        total += entrada.stat().st_size
                    elif entrada.is_dir(follow_symlinks=False):
                        total += self._calcular_tamanho_pasta(entrada.path)
        except OSError as e:
            print("[ERRO]: Falha na leitura das pastas")
        return total

        
    def excluir_ocorrencias(self, imagem_deletar: str, id):
        """ O JS retorna o nome da foto, por conta da função 
            dados ocorrencia que está configurada para fornecer
            esse dado """

        with self._lock:
            # Cria o caminho completo para a foto
            caminho_ocorrencia = os.path.join(self._PASTA_FOTOS, os.path.basename(imagem_deletar))
            if caminho_ocorrencia and os.path.isfile(caminho_ocorrencia):
                if self._bytes_mapeados:
                    self._bytes_ocupados = max(0,(self._bytes_ocupados - (os.path.getsize(caminho_ocorrencia))))
                os.remove(caminho_ocorrencia)

            else:
                tempo_atual = time.time()
                if abs(self._aviso_caminho - tempo_atual) > 5:
                    mensagem = "[AVISO]: Não existe registros nesse caminho!"
                    print(mensagem)
                    self._log(mensagem)
                    self._aviso_caminho = tempo_atual

            conexao = None
            try:
                conexao = sqlite3.connect(self._CAMINHO_BANCO, timeout=10.0)
                cursor = conexao.cursor()
                """ [id] se colocar só id o python entende como um 
                    numero e não como um parametro para referenciar
                    o id """

                cursor.execute("DELETE FROM ocorrencias WHERE id = ?", ([id]))

                conexao.commit()

            except sqlite3.Error as e:
                mensagem = f"[ERRO]: Falha no banco de dados | detalhes do erro: {e}"
                print(mensagem)
                self._log(mensagem)

            finally:
                if conexao:
                    conexao.close()


    def calcular_dados_dashboard(self):
        with self._lock:
            dados = self.dados_ocorrencias() # Pega os dados do banco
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