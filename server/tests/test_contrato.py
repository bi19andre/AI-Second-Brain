# Contrato back ↔ front: o formato (chaves e tipos) da carga que o Python gera hoje é o da fixture do front
# (web/test/fixtures/contrato.json), que o vitest valida contra os schemas zod de web/src/contract/.
# Mudou o formato de propósito: cd server && python3 -m tests.contrato --gravar, ajuste o schema e rode
# cd web && npm test.
# Execução: cd server && python3 -m unittest tests.test_contrato -v   (precisa de networkx e git)
import importlib.util
import json
import os
import shutil
import sys
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))

from tests import contrato  # noqa: E402

TEM_NETWORKX = importlib.util.find_spec("networkx") is not None

# campos que podem vir nulos: a fixture precisa ter os dois casos, ou o schema do front não é exercitado
NULAVEIS = {
    "specs": ("index", "andamento_pct", "andamento_fonte", "arquivado_em", "motivo", "substituido_por",
              "status_fonte", "primeira_aparicao_git"),
    "adrs": ("num", "data"),
}


@unittest.skipUnless(TEM_NETWORKX and shutil.which("git"), "precisa de networkx e git")
class Contrato(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.novo = contrato.gerar()
        with open(contrato.FIXTURE, encoding="utf-8") as f:
            cls.fixture = json.load(f)

    def test_formato_igual_ao_da_fixture(self):
        novo, velho = contrato.forma(self.novo), contrato.forma(self.fixture)
        so_novo = sorted(p for p in novo - velho)
        so_fixture = sorted(p for p in velho - novo)
        self.assertFalse(so_novo or so_fixture,
                         "o formato da carga mudou; regrave a fixture (cd server && python3 -m tests.contrato --gravar),"
                         " ajuste web/src/contract/schema.ts e rode cd web && npm test.\n"
                         f"só no Python de hoje: {so_novo[:20]}\nsó na fixture: {so_fixture[:20]}")

    def test_fixture_cobre_os_campos_nulaveis(self):
        st = self.fixture["ao_vivo"]["status"]
        for colecao, campos in NULAVEIS.items():
            for campo in campos:
                valores = [item[campo] for item in st[colecao]]
                with self.subTest(f"{colecao}.{campo}"):
                    self.assertIn(None, valores)
                    self.assertTrue(any(v is not None for v in valores))

    def test_avisos_do_sse_cobrem_os_nulaveis(self):
        avisos = self.fixture["avisos"]
        for campo in ("grafo_msg", "gerado_em", "grafo_gerado_em", "status_erro", "status_erro_em"):
            with self.subTest(campo):
                self.assertIn(None, [a[campo] for a in avisos])
                self.assertTrue(any(a[campo] is not None for a in avisos))
        self.assertEqual([a["versao_status"] for a in avisos], [0, 1, 1])

    def test_dois_modos(self):
        vivo, retrato = self.fixture["ao_vivo"], self.fixture["retrato"]
        self.assertEqual((vivo["modo"], vivo["grafo_estado"]), ("ao-vivo", "pronto"))
        self.assertIsNotNone(vivo["grafo"]["universo"])
        self.assertEqual((retrato["modo"], retrato["grafo_estado"], retrato["grafo"]), ("retrato", "ausente", None))
        self.assertTrue(vivo["status"]["com_historico"])
        self.assertFalse(retrato["status"]["com_historico"])
        self.assertNotIn("commits_specs_repo", retrato["status"]["resumo"])   # só com histórico

    def test_sem_caminho_da_maquina(self):
        texto = json.dumps(self.fixture, ensure_ascii=False)
        for pedaco in ("/home/", "/mnt/", "\\\\Users\\\\", "AppData"):
            self.assertNotIn(pedaco, texto)


if __name__ == "__main__":
    unittest.main()
