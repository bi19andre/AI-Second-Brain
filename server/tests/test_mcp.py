# Servidor MCP (vault_mcp.py) de ponta a ponta: processo de verdade, JSON-RPC por stdio, vault temporário.
# Execução: cd server && python3 -m unittest discover -s tests -v   (precisa de networkx)
import json
import os
import subprocess
import sys
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from test_context import vault_de_teste  # noqa: E402

SERVIDOR = os.path.join(os.path.dirname(os.path.dirname(AQUI)), "vault_mcp.py")   # entrada da raiz do repo


class TestServidorMCP(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        raiz, mem = vault_de_teste(cls.tmp.name)
        # fora do cp1252 (o padrão do stdio em pipe no Windows): o servidor tem de falar UTF-8 nos dois sentidos
        with open(os.path.join(raiz, "Proj", "00_Context", "Simbolos.md"), "w", encoding="utf-8") as f:
            f.write("# Símbolos\n\nnota ≥ 7 — ação\n")
        env = dict(os.environ, VAULT_PANEL_VAULT=os.path.join(raiz, "Proj"), VAULT_PANEL_MEMORY=mem,
                   VAULT_MCP_NO_LOCAL_ENV="1", VAULT_PANEL_EXCLUDE="", VAULT_PANEL_EXCLUDE_KEEP="")
        pedidos = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize",
             "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "teste"}}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "search_docs", "arguments": {"query": "central"}}},
            {"jsonrpc": "2.0", "id": 4, "method": "tools/call",
             "params": {"name": "context_pack", "arguments": {"id": "Proj/00_Context/Central.md", "max_tokens": 4000}}},
            {"jsonrpc": "2.0", "id": 5, "method": "tools/call", "params": {"name": "read_doc", "arguments": {"id": "../../etc/passwd"}}},
            {"jsonrpc": "2.0", "id": 6, "method": "tools/call",
             "params": {"name": "neighbors", "arguments": {"id": "Proj/00_Context/Central.md", "hops": 2}}},
            {"jsonrpc": "2.0", "id": 7, "method": "tools/call", "params": {"name": "vault_metrics", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 8, "method": "tools/call", "params": {"name": "neighbors", "arguments": {}}},
            {"jsonrpc": "2.0", "id": 9, "method": "resources/list"},
            {"jsonrpc": "2.0", "id": 10, "method": "tools/call",
             "params": {"name": "read_doc", "arguments": {"id": "Proj/00_Context/Simbolos.md"}}},
            {"jsonrpc": "2.0", "id": 11, "method": "tools/call", "params": {"name": "search_docs", "arguments": {"query": "símbolos"}}},
        ]
        entrada = "".join(json.dumps(p, ensure_ascii=False) + "\n" for p in pedidos) + "isto não é json\n"
        r = subprocess.run([sys.executable, SERVIDOR], input=entrada, capture_output=True, encoding="utf-8", env=env,
                           timeout=120)
        cls.stderr = r.stderr
        linhas = [json.loads(x) for x in r.stdout.splitlines() if x.strip()]
        cls.resp = {x.get("id"): x for x in linhas}
        cls.n_linhas = len(linhas)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def texto(self, mid):
        return self.resp[mid]["result"]["content"][0]["text"]

    def test_initialize_e_notificacao_sem_resposta(self):
        r = self.resp[1]["result"]
        self.assertEqual(r["protocolVersion"], "2025-06-18")
        self.assertIn("tools", r["capabilities"])
        self.assertEqual(self.n_linhas, 12, self.stderr)   # 11 pedidos com id + o JSON inválido; a notificação não responde

    def test_lista_as_cinco_ferramentas(self):
        nomes = {t["name"] for t in self.resp[2]["result"]["tools"]}
        self.assertEqual(nomes, {"search_docs", "read_doc", "neighbors", "vault_metrics", "context_pack"})

    def test_busca_e_pacote(self):
        achados = json.loads(self.texto(3))
        self.assertEqual(achados[0]["id"], "Proj/00_Context/Central.md")
        md = self.texto(4)
        self.assertIn("# Pacote de contexto: Central", md)
        self.assertIn("`Proj/00_Context/Vizinho.md`", md)

    def test_vizinhos_e_metricas(self):
        v = json.loads(self.texto(6))
        self.assertIn("Proj/00_Context/Longe.md", {d["id"] for d in v["docs"]})
        self.assertGreater(json.loads(self.texto(7))["docs"], 4)

    def test_nao_le_fora_do_grafo(self):
        self.assertTrue(self.resp[5]["result"]["isError"])

    def test_fala_utf8_nos_dois_sentidos(self):
        self.assertIn("nota ≥ 7 — ação", self.texto(10))
        self.assertEqual(json.loads(self.texto(11))[0]["id"], "Proj/00_Context/Simbolos.md")

    def test_erros_de_protocolo(self):
        self.assertEqual(self.resp[8]["error"]["code"], -32602)    # sem id
        self.assertEqual(self.resp[9]["error"]["code"], -32601)    # método que não existe
        self.assertEqual(self.resp[None]["error"]["code"], -32700)  # linha que não é JSON


if __name__ == "__main__":
    unittest.main()
