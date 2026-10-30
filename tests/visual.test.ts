import { describe, expect, test } from 'vitest'
import { diasEntre, haQuanto, iniciais, rotuloDia, variacaoPct } from '../src/shared/visual'

describe('visual', () => {
  test('iniciais', () => {
    expect(iniciais('Mercado Bom Preço')).toBe('MB')
    expect(iniciais('Ótica Visão Clara')).toBe('ÓV')
    expect(iniciais('Padaria do Zé')).toBe('PD')
    expect(iniciais('')).toBe('')
  })
  test('variacaoPct', () => {
    expect(variacaoPct(24860, 21340)).toBe(16)
    expect(variacaoPct(900, 1000)).toBe(-10)
    expect(variacaoPct(500, 0)).toBeNull()
  })
  test('diasEntre', () => {
    expect(diasEntre('2026-10-20', '2026-10-30')).toBe(10)
  })
  test('rotuloDia', () => {
    expect(rotuloDia('2026-10-30', '2026-10-30')).toBe('hoje')
    expect(rotuloDia('2026-10-29', '2026-10-30')).toBe('ontem')
    expect(rotuloDia('2026-10-27', '2026-10-30')).toBe('terça')
    expect(rotuloDia('2026-10-01', '2026-10-30')).toBe('')
  })
  test('haQuanto', () => {
    expect(haQuanto(0)).toBe('hoje')
    expect(haQuanto(1)).toBe('há 1 dia')
    expect(haQuanto(7)).toBe('há 7 dias')
  })
})
