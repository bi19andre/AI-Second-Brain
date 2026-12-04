# O front (web/) compila para UM HTML versionado (server/secondbrain/static/panel.html) que o Python serve com os dados embutidos.
# Barra o HTML compilado de fontes que já mudaram (carimbo fontes-sha256, mesmo cálculo do web/fonte.ts) e confere
# os marcadores que o Python troca. Mudou algo em web/: cd web && npm run build, e commite o server/secondbrain/static/panel.html.
# Execução: cd server && python3 -m unittest tests.test_panel_html -v
import hashlib
import json
import os
import re
import sys
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.dirname(AQUI)
WEB = os.path.join(os.path.dirname(SERVER), "web")
sys.path.insert(0, SERVER)

from secondbrain import config, render  # noqa: E402

FIXOS = ["index.html", "vite.config.ts", "fonte.ts", "package-lock.json"]


def hash_das_fontes():
    rels = list(FIXOS)
    for base, _dirs, nomes in os.walk(os.path.join(WEB, "src")):
        rels += [os.path.relpath(os.path.join(base, n), WEB).replace(os.sep, "/") for n in nomes]
    h = hashlib.sha256()
    for rel in sorted(rels):
        with open(os.path.join(WEB, rel), "rb") as f:
            dados = f.read().replace(b"\r\n", b"\n")   # clone do Windows (autocrlf) dá o mesmo carimbo
        h.update(rel.encode() + b"\0" + dados + b"\0")
    return h.hexdigest()


class PanelHtml(unittest.TestCase):
    def setUp(self):
        with open(render.PANEL_HTML, encoding="utf-8") as f:
            self.html = f.read()

    def test_compilado_das_fontes_atuais(self):
        m = re.search(r"fontes-sha256: ([0-9a-f]{64})", self.html)
        self.assertIsNotNone(m, "server/secondbrain/static/panel.html sem carimbo: gere com 'cd web && npm run build'")
        self.assertEqual(m.group(1), hash_das_fontes(),
                         "server/secondbrain/static/panel.html desatualizado em relação ao web/: rode 'cd web && npm run build' e commite")

    def test_arquivo_unico_sem_asset_externo(self):
        self.assertEqual(self.html.count("__DATA__"), 1)
        self.assertNotRegex(self.html, r'<script[^>]+src="\./', "script local fora do HTML: o retrato abre como arquivo")
        self.assertNotRegex(self.html, r'<link[^>]+stylesheet[^>]+href="\./', "CSS local fora do HTML")
        self.assertIn("data:font/woff2;base64,", self.html)
        self.assertIn('rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,', self.html)

    def test_render_injeta_dados_e_lancador(self):
        meta = {"modo": "retrato", "grafo_estado": "ausente", "grafo_msg": None}
        status = render.embed_json({"marca": "x</script>y"})
        page = render.render_page(status, "null", meta)
        self.assertNotIn("__DATA__", page)
        bloco = re.search(r'<script type="application/json" id="dados">(.*?)</script>', page, re.S).group(1)
        self.assertEqual(json.loads(bloco)["status"]["marca"], "x</script>y")
        self.assertIn(config.LANCADOR, page)


if __name__ == "__main__":
    unittest.main()
