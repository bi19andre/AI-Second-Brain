# Caminho do vault é estado que muda: --vault (config.set_vault) e o seletor de projeto (project_json) trocam
# config.VAULT e as pastas derivadas. Todo módulo lê config.X na hora; um "from .config import VAULT" congelaria o
# valor e o seletor montaria o projeto errado sem erro.
# Execução: cd server && python3 -m unittest tests.test_config_vault -v
import json
import os
import sys
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))

from secondbrain import config  # noqa: E402
from secondbrain.model import status  # noqa: E402


def escreve(caminho, texto):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    with open(caminho, "w", encoding="utf-8") as f:
        f.write(texto)


class ConfigDoVault(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        raiz = self.tmp.name
        for proj, spec in (("Alfa_dev", "Login"), ("Beta_dev", "Pagamentos")):
            escreve(os.path.join(raiz, proj, "01_Specs", spec + ".md"),
                    f"---\nstatus: aprovada\n---\n# {spec} do {proj}\n\n- [x] feito\n- [ ] falta\n")
            escreve(os.path.join(raiz, proj, "02_Memory", "ADR-001-inicio-2026-12.md"),
                    f"# ADR-001 — início do {proj}\n\n**Data:** 2026-12-01\n**Status:** Aceito\n")
        self.alfa = os.path.join(raiz, "Alfa_dev")
        self.salvo = (config.VAULT, status._BASE[0], dict(status._PROJ))
        config.set_vault(self.alfa)
        status._BASE[0] = self.alfa
        status._PROJ.clear()

    def tearDown(self):
        config.set_vault(self.salvo[0])
        status._BASE[0] = self.salvo[1]
        status._PROJ.clear()
        status._PROJ.update(self.salvo[2])
        self.tmp.cleanup()

    def test_set_vault_move_as_pastas_derivadas(self):
        self.assertEqual(config.VAULT, self.alfa)
        self.assertEqual(config.SPECS_DIR, os.path.join(self.alfa, "01_Specs"))
        self.assertEqual(config.INBOX_DIR, os.path.join(self.alfa, "02_Memory", "_inbox"))
        modelo = status.build_model(True)
        self.assertEqual(modelo["projeto"], "Alfa_dev")
        self.assertEqual([s["titulo"] for s in modelo["specs"]], ["Login do Alfa_dev"])

    def test_outro_projeto_monta_o_pedido_e_devolve_o_principal(self):
        corpo = status.project_json("Beta_dev")
        modelo = json.loads(corpo)
        self.assertEqual(modelo["projeto"], "Beta_dev")
        self.assertEqual([s["titulo"] for s in modelo["specs"]], ["Pagamentos do Beta_dev"])
        self.assertEqual(config.VAULT, self.alfa)
        self.assertEqual(config.SPECS_DIR, os.path.join(self.alfa, "01_Specs"))
        self.assertEqual(status.build_model(True)["projeto"], "Alfa_dev")

    def test_nome_fora_do_vault_nao_vira_caminho(self):
        self.assertIsNone(status.project_json("../Alfa_dev"))
        self.assertIsNone(status.project_json("Inexistente_dev"))


if __name__ == "__main__":
    unittest.main()
