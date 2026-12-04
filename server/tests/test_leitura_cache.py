# Cache de leitura do grafo (vault_graph.ler_texto): relê só o que mudou, usa a assinatura das varreduras quando
# existe e esquece o que saiu do vault; a reconstrução segue enxergando link novo e arquivo apagado.
# Execução: cd server && python3 -m unittest discover -s tests -v   (precisa de networkx)
import os
import sys
import tempfile
import unittest
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))

from secondbrain import graph as vault_graph  # noqa: E402


def escreve(p, texto, mtime_ns=None):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f:
        f.write(texto)
    if mtime_ns is not None:
        os.utime(p, ns=(mtime_ns, mtime_ns))


class TestCacheDeLeitura(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.raiz = os.path.join(self.tmp.name, "vault")
        vault_graph._TEXTOS.clear()
        self._fontes = list(vault_graph._FONTES_DE_ASSINATURA)
        vault_graph._FONTES_DE_ASSINATURA.clear()

    def tearDown(self):
        vault_graph._TEXTOS.clear()
        vault_graph._FONTES_DE_ASSINATURA[:] = self._fontes
        self.tmp.cleanup()

    def test_le_uma_vez_e_rele_quando_muda(self):
        p = os.path.join(self.raiz, "Proj/00_Context/A.md")
        escreve(p, "um", mtime_ns=1_000_000_000_000_000_000)
        aberturas = []
        real = open

        def contando(*a, **k):
            if (a[1] if len(a) > 1 else k.get("mode", "r")) == "r":   # só leitura (a escrita do teste não conta)
                aberturas.append(a[0])
            return real(*a, **k)

        with mock.patch("builtins.open", contando):
            self.assertEqual(vault_graph.ler_texto(p), "um")
            self.assertEqual(vault_graph.ler_texto(p), "um")
            self.assertEqual(len(aberturas), 1, "segunda leitura sem mudança tem de vir do cache")
            escreve(p, "dois!", mtime_ns=1_000_000_000_500_000_000)
            self.assertEqual(vault_graph.ler_texto(p), "dois!")
            self.assertEqual(len(aberturas), 2)

    def test_assinatura_da_fonte_dispensa_o_stat(self):
        p = os.path.join(self.raiz, "Proj/00_Context/A.md")
        escreve(p, "um")
        sigs = {p: (1, 2)}
        vault_graph.registrar_fonte_de_assinaturas(lambda c: sigs.get(c))
        self.assertEqual(vault_graph.ler_texto(p), "um")
        escreve(p, "mudou")       # a varredura ainda não viu: segue o texto antigo
        with mock.patch("os.stat", side_effect=AssertionError("stat com a assinatura já conhecida")):
            self.assertEqual(vault_graph.ler_texto(p), "um")
            sigs[p] = (3, 5)      # a varredura viu: relê
            self.assertEqual(vault_graph.ler_texto(p), "mudou")

    def test_reconstrucao_ve_link_novo_e_esquece_apagado(self):
        a = os.path.join(self.raiz, "Proj/00_Context/A.md")
        b = os.path.join(self.raiz, "Proj/00_Context/B.md")
        escreve(a, "# A\n", mtime_ns=1_000_000_000_000_000_000)
        escreve(b, "# B\n", mtime_ns=1_000_000_000_000_000_000)
        G, _, _ = vault_graph.build(vault=self.raiz, memory_dir="", universe=True, main="Proj")
        self.assertFalse(G.has_edge("Proj/00_Context/A.md", "Proj/00_Context/B.md"))
        escreve(a, "# A\nliga [[B]]\n", mtime_ns=1_000_000_000_500_000_000)
        G, _, _ = vault_graph.build(vault=self.raiz, memory_dir="", universe=True, main="Proj")
        self.assertTrue(G.has_edge("Proj/00_Context/A.md", "Proj/00_Context/B.md"))
        os.remove(b)
        G, _, _ = vault_graph.build(vault=self.raiz, memory_dir="", universe=True, main="Proj")
        self.assertNotIn("Proj/00_Context/B.md", G)
        self.assertNotIn(b, vault_graph._TEXTOS)


if __name__ == "__main__":
    unittest.main()
