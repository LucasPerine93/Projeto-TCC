import hashlib
import secrets
import time
import threading

class Seguranca:
    def __init__(self, salt_salvo: bytes, hash_salvo: bytes):

        self.__salt_salvo = salt_salvo
        self.__hash_salvo = hash_salvo

        self.__sessoes_ativas: dict[str, float] = {}
        self._TEMPO_EXPIRAR = 1800 # Segundos

        self._lock = threading.RLock()

    """
        n = quantidade de iterações que a CPU vai fazer
        r = tamanho do bloco de memoria sequencial que vai ser utilizado
        p = quantidade de threads podem rodar para executar o hash
    """

    def validar_senha(self, senha_digitada) -> bool:
        if not isinstance(senha_digitada, str):
            return False

        hash_tentativa = hashlib.scrypt(
            senha_digitada.encode('utf-8'),
            salt=self.__salt_salvo,
            n=16384, r=8, p=1
        )

        return secrets.compare_digest(hash_tentativa, self.__hash_salvo)

    def criar_sessao(self) -> str:
        with self._lock:
            self._limpar_expiradas()
            token = secrets.token_urlsafe(32)
            self.__sessoes_ativas[token] = time.time() + self._TEMPO_EXPIRAR
        return token

    def validar_sessao(self, token: str | None) -> bool:
        with self._lock:
            if not token or token not in self.__sessoes_ativas:
                return False

            if time.time() > self.__sessoes_ativas[token]:
                self.encerrar_sessao(token)
                return False

            self.__sessoes_ativas[token] = time.time() + self._TEMPO_EXPIRAR
        return True

    def encerrar_sessao(self, token: str | None) -> None:
        with self._lock:
            self.__sessoes_ativas.pop(token, None)

    def _limpar_expiradas(self) -> None:
        agora = time.time()
        vencidas = [t for t, exp in self.__sessoes_ativas.items() if agora > exp]
        for t in vencidas:
            del self.__sessoes_ativas[t]