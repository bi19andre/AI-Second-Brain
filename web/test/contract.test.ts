// Contrato back ↔ front: a fixture que o Python gera (server/tests/contrato.py, vault sintético) passa nos
// schemas estritos de src/contract/schema.ts. Python mudou o formato: regrave a fixture e ajuste o schema.
// Execução: cd web && npm test
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Boot, Grafo, Spec, Status, Versao } from '../src/contract/schema'

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'contrato.json'), 'utf8')) as {
  ao_vivo: unknown
  retrato: unknown
  avisos: unknown[]
}

function erros(r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return r.success ? [] : r.error!.issues.slice(0, 10).map((i) => `${i.path.join('.')}: ${i.message}`)
}

describe('contrato da carga embutida (#dados)', () => {
  it('modo ao vivo (com histórico e grafo) passa no schema', () => {
    expect(erros(Boot.safeParse(fixture.ao_vivo))).toEqual([])
  })

  it('retrato sem histórico e sem grafo passa no schema', () => {
    const r = Boot.safeParse(fixture.retrato)
    expect(erros(r)).toEqual([])
    expect(r.data?.grafo).toBeNull()
    expect(r.data?.status.resumo.commits_specs_repo).toBeUndefined()
  })

  it('campo novo que o schema não conhece reprova (schema estrito)', () => {
    const boot = structuredClone(fixture.ao_vivo) as { status: { specs: Record<string, unknown>[] } }
    boot.status.specs[0].campo_novo = 1
    expect(Boot.safeParse(boot).success).toBe(false)
  })

  it('campo que sumiu reprova', () => {
    const boot = structuredClone(fixture.ao_vivo) as { grafo: { metricas: Record<string, unknown> } }
    delete boot.grafo.metricas.pontes
    expect(Boot.safeParse(boot).success).toBe(false)
  })

  it('arestas são [origem, destino, 0|1] dentro de nos', () => {
    const g = Grafo.parse((fixture.ao_vivo as { grafo: unknown }).grafo)
    for (const [a, b] of g.arestas) {
      expect(a).toBeLessThan(g.nos.length)
      expect(b).toBeLessThan(g.nos.length)
    }
    expect(g.universo?.nos.every((n) => typeof n.projeto === 'string')).toBe(true)
  })

  it('specs e status com os campos que o painel lê', () => {
    const st = Status.parse((fixture.ao_vivo as { status: unknown }).status)
    expect(st.specs.length).toBeGreaterThan(0)
    for (const sp of st.specs) {
      Spec.parse(sp)
      expect(sp.historico.at(-1)?.hoje).toBe(true)   // o último ponto é o arquivo de hoje
    }
  })
})

describe('contrato do aviso do SSE (event: versao)', () => {
  it('recém-subido, pronto e com falha passam no schema', () => {
    expect(fixture.avisos).toHaveLength(3)
    for (const a of fixture.avisos) expect(erros(Versao.safeParse(a))).toEqual([])
  })

  it('a versão do grafo do aviso é a do /graph.json de cima: o universo não tem versão', () => {
    const vivo = fixture.ao_vivo as { grafo: { versao?: number; universo: Record<string, unknown> } }
    expect(vivo.grafo.versao).toBe(1)
    expect('versao' in vivo.grafo.universo).toBe(false)
  })
})
