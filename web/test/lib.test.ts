// Utilitários puros de data e texto (src/lib/), sem DOM.
// Execução: cd web && npm test
import { describe, expect, it, vi } from 'vitest'
import { addD, br, brc, dias, ds, pd, segunda } from '../src/lib/datas'
import { cleanMd, debounce, fold, nfmt, plural, shortTitle } from '../src/lib/texto'

describe('datas (datas-calendário em UTC)', () => {
  it('ida e volta sem deslocar o dia', () => {
    expect(ds(pd('2026-12-04'))).toBe('2026-12-04')
    expect(ds(addD(pd('2026-12-31'), 1))).toBe('2027-01-01')
  })
  it('segunda-feira da semana', () => {
    expect(segunda('2026-12-04')).toBe('2026-11-30')   // sexta
    expect(segunda('2026-11-30')).toBe('2026-11-30')   // a própria segunda
    expect(segunda('2026-12-06')).toBe('2026-11-30')   // domingo fecha a semana
  })
  it('dias entre datas atravessa o horário de verão sem fração', () => {
    expect(dias('2026-01-01', '2026-12-31')).toBe(364)
    expect(dias('2026-12-04', '2026-12-01')).toBe(-3)
  })
  it('formato brasileiro e vazio', () => {
    expect(br('2026-12-04')).toBe('04/12/2026')
    expect(brc('2026-12-04')).toBe('04/12')
    expect(br(null)).toBe('—')
    expect(brc('')).toBe('—')
  })
})

describe('texto', () => {
  it('número e plural em pt-BR', () => {
    expect(nfmt(1234567)).toBe('1.234.567')
    expect(plural(1, 'spec', 'specs')).toBe('1 spec')
    expect(plural(1200, 'spec', 'specs')).toBe('1.200 specs')
    expect(plural(0, 'spec', 'specs')).toBe('0 specs')
  })
  it('fold tira acento e caixa', () => {
    expect(fold('Ação Ç ÉPICA')).toBe('acao c epica')
    expect(fold(null)).toBe('')
  })
  it('cleanMd tira wikilink, <br>, crase e asterisco', () => {
    expect(cleanMd('[[ADR-1|o ADR]] e [[nota]]<br/>`x` **y**')).toBe('o ADR e nota x y')
  })
  it('shortTitle tira o "Spec:" e o "— Spec"', () => {
    expect(shortTitle('Spec: Painel do grafo')).toBe('Painel do grafo')
    expect(shortTitle('Painel do grafo — Spec')).toBe('Painel do grafo')
    expect(shortTitle('Especificação geral')).toBe('Especificação geral')
  })
  it('debounce chama uma vez, com o último argumento', () => {
    vi.useFakeTimers()
    const f = vi.fn()
    const d = debounce(f, 140)
    d('a'); d('b'); vi.advanceTimersByTime(139)
    expect(f).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(f).toHaveBeenCalledExactlyOnceWith('b')
    vi.useRealTimers()
  })
})
