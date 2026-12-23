import hashlib
import secrets

class Seguranca:
    def __init__(self, salt_salvo: bytes, hash_salvo: bytes):

        self.__salt_salvo = salt_salvo
        self.__hash_salvo = hash_salvo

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