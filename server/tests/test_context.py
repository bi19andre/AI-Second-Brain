# Pacote de contexto e consultas ao grafo (vault_context) sobre um vault temporário.
# Execução: cd server && python3 -m unittest discover -s tests -v   (precisa de networkx)
import os
import sys
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))

from secondbrain import context as vault_context  # noqa: E402
from secondbrain import graph as vault_graph  # noqa: E402


def escreve(raiz, rel, texto):
    p = os.path.join(raiz, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(texto)


def vault_de_teste(tmp):
    raiz, mem = os.path.join(tmp, "vault"), os.path.join(tmp, "memoria")
    escreve(raiz, "Proj/00_Context/Central.md", "---\nstatus: ativo\n---\n# Central\nLiga [[Vizinho]] e [[Outro]].\n")
    escreve(raiz, "Proj/00_Context/Vizinho.md", "# Vizinho\nVolta para [[Central]] e vai a [[Longe]].\n")
    escreve(raiz, "Proj/00_Context/Outro.md", "# Outro\n" + ("texto comprido " * 400) + "\n")
    escreve(raiz, "Proj/00_Context/Longe.md", "# Longe\nSó a dois saltos do central.\n")
    escreve(raiz, "Proj/00_Context/Solto.md", "# Solto\nNinguém liga aqui.\n")
    escreve(mem, "nota-do-agente.md", "Memória que cita [[Central]].\n")
    return raiz, mem


class TestPacoteDeContexto(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        raiz, mem = vault_de_teste(cls.tmp.name)
        G, broken, _ = vault_graph.build(vault=raiz, memory_dir=mem, universe=True, main="Proj")
        modelo = vault_graph.graph_model(G, broken, universe=True)
        cls.g = vault_context.Grafo(modelo, raiz, mem)
        cls.ids = {n["rotulo"]: n["id"] for n in modelo["nos"]}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_busca_por_palavra_sem_acento_e_caixa(self):
        achados = [x["id"] for x in self.g.buscar("VIZINHO")]
        self.assertEqual(achados, [self.ids["Vizinho"]])
        self.assertEqual(self.g.buscar("   "), [])

    def test_vizinhos_por_saltos(self):
        c = self.ids["Central"]
        um = self.g.vizinhos(c, 1)
        self.assertEqual(um[c], 0)
        self.assertEqual(um[self.ids["Vizinho"]], 1)
        self.assertNotIn(self.ids["Longe"], um)
        self.assertEqual(self.g.vizinhos(c, 2)[self.ids["Longe"]], 2)
        self.assertNotIn(self.ids["Solto"], self.g.vizinhos(c, 3))

    def test_pacote_traz_central_vizinhos_e_caminhos(self):
        md = self.g.pacote(self.ids["Central"], saltos=1, max_tokens=8000)
        self.assertIn("# Pacote de contexto: Central", md)
        self.assertIn("`" + self.ids["Vizinho"] + "`", md)
        self.assertIn("Volta para [[Central]]", md)
        self.assertNotIn("status: ativo", md)          # frontmatter fora do texto
        self.assertNotIn("Só a dois saltos", md)       # Longe está a 2 saltos

    def test_pacote_respeita_o_limite_e_lista_o_que_ficou_fora(self):
        md = self.g.pacote(self.ids["Central"], saltos=1, max_tokens=600)
        self.assertLessEqual(vault_context.tokens(md), 600)
        linha_outro = next(ln for ln in md.splitlines() if ln.startswith("- `" + self.ids["Outro"]))
        self.assertTrue(linha_outro.endswith("só no mapa"))   # comprido demais: fica no mapa, sem o texto
        self.assertNotIn("texto comprido texto comprido", md)
        self.assertIn("Liga [[Vizinho]]", md)          # o central sempre entra

    def test_central_maior_que_o_limite_entra_cortado(self):
        md = self.g.pacote(self.ids["Outro"], saltos=1, max_tokens=500)
        self.assertLessEqual(vault_context.tokens(md), 500)
        self.assertIn("(cortado: não coube no limite)", md)

    def test_memoria_do_agente_e_lida_da_pasta_da_memoria(self):
        mid = next(i for i in self.ids.values() if i.startswith("memoria/"))
        self.assertIn("Memória que cita", self.g.ler(mid))

    def test_nao_le_fora_do_grafo_nem_fora_da_raiz(self):
        self.assertIsNone(self.g.ler("../../etc/passwd"))
        self.assertIsNone(self.g.caminho("Proj/00_Context/NaoExiste.md"))
        self.assertIsNone(self.g.pacote("nada.md"))

    def test_metricas_resumidas(self):
        m = self.g.metricas()
        self.assertEqual(m["docs"], len(self.ids))
        self.assertTrue(m["mais_centrais"])


if __name__ == "__main__":
    unittest.main()
