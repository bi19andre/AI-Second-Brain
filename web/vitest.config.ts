// Testes do front (vitest). Separado do vite.config.ts: o build gera o HTML único; o teste não precisa disso.
// Execução: npm test
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['test/**/*.test.{ts,tsx}', 'src/**/*.test.{ts,tsx}'] },
})
