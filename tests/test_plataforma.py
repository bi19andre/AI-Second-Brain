# Caminho do link "Abrir no Obsidian" em cada plataforma (vault_status.obsidian_path): Windows, Linux e Mac usam o
# próprio caminho; no WSL o Obsidian roda no Windows, então /mnt/c vira C:\ e o resto vai pela rede do WSL.
# Execução: python3 -m unittest discover -s tests -v   (na raiz do repo)
import os
import sys
import unittest
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(AQUI))

import vault_status  # noqa: E402

POSIX = os.name != "nt"


class TestLinkDoObsidian(unittest.TestCase):
    def test_sem_caminho(self):
        self.assertIsNone(vault_status.obsidian_path(""))

    @unittest.skipUnless(POSIX, "caminhos POSIX")
    def test_linux_e_mac_usam_o_proprio_caminho(self):
        with mock.patch.object(vault_status, "no_wsl", return_value=False):
            self.assertEqual(vault_status.obsidian_path("/home/ana/Vault/Proj_dev"), "/home/ana/Vault/Proj_dev")
            self.assertEqual(vault_status.obsidian_path("/mnt/data/Vault"), "/mnt/data/Vault")   # /mnt fora do WSL não é unidade

    @unittest.skipUnless(POSIX, "caminhos POSIX")
    def test_wsl_unidade_do_windows(self):
        with mock.patch.object(vault_status, "no_wsl", return_value=True):
            self.assertEqual(vault_status.obsidian_path("/mnt/c/Users/ana/Vault"), "C:\\Users\\ana\\Vault")

    @unittest.skipUnless(POSIX, "caminhos POSIX")
    def test_wsl_caminho_do_linux_pela_rede_do_wsl(self):
        with mock.patch.object(vault_status, "no_wsl", return_value=True), \
                mock.patch.dict(os.environ, {"WSL_DISTRO_NAME": "Ubuntu"}):
            self.assertEqual(vault_status.obsidian_path("/home/ana/Vault"), "\\\\wsl.localhost\\Ubuntu\\home\\ana\\Vault")
        with mock.patch.object(vault_status, "no_wsl", return_value=True), mock.patch.dict(os.environ, clear=True):
            self.assertIsNone(vault_status.obsidian_path("/home/ana/Vault"))   # sem a distro, sem link

    @unittest.skipIf(POSIX, "só no Windows")
    def test_windows_usa_o_proprio_caminho(self):
        self.assertEqual(vault_status.obsidian_path("C:\\Users\\ana\\Vault"), "C:\\Users\\ana\\Vault")
        self.assertFalse(vault_status.no_wsl())


if __name__ == "__main__":
    unittest.main()
