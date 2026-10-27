import { describe, it, expect } from 'vitest'
import { encaixeBobina, encaixeChapa, encaixeFolha } from '@shared/motor/encaixe'

const semOp = { margemCm: 0, espacoCm: 0, sangriaCm: 0 }

describe('encaixeBobina', () => {
  it('1 un usa a menor dimensão', () => {
    expect(encaixeBobina({ l: 50, a: 30 }, 1, 120).comprimentoCm).toBe(30)
  })
  it('empate prefere não girada', () => {
    const r = encaixeBobina({ l: 50, a: 30 }, 10, 120)
    expect(r.comprimentoCm).toBe(150)
    expect(r.girada).toBe(false)
  })
  it('escolhe girada quando menor', () => {
    const r = encaixeBobina({ l: 50, a: 20 }, 6, 120)
    expect(r.comprimentoCm).toBe(50)
    expect(r.girada).toBe(true)
  })
  it('peça maior que a bobina', () => {
    const g = encaixeBobina({ l: 300, a: 200 }, 1, 120)
    expect(g.faixasPorPeca).toBe(2)
    expect(g.comprimentoCm).toBe(600)
    expect(g.aviso).toMatch(/maior/)
  })
  it('espaçamento entra na conta e o desenho tem coordenadas', () => {
    const r = encaixeBobina({ l: 50, a: 30 }, 4, 105, 5)
    expect(r.porLinha).toBe(2)
    expect(r.comprimentoCm).toBe(65)
    expect(r.desenho).toHaveLength(2)
    expect(r.desenho[1]).toEqual({ x: 55, y: 0, l: 50, a: 30 })
  })
  it('qtd 0 não quebra', () => {
    const r = encaixeBobina({ l: 50, a: 30 }, 0, 120)
    expect(r.comprimentoCm).toBe(0)
    expect(r.aviso).toBeNull()
    expect(r.desenho).toEqual([])
  })
})

describe('encaixeChapa', () => {
  it('6 por chapa', () => {
    const c = encaixeChapa({ l: 60, a: 40 }, 1, { l: 200, a: 100 })
    expect(c.porChapa).toBe(6)
    expect(c.chapasFracao).toBeCloseTo(1 / 6)
    expect(c.chapasInteiras).toBe(1)
    expect(c.desenho).toHaveLength(6)
  })
  it('peça maior que a chapa', () => {
    const cg = encaixeChapa({ l: 250, a: 120 }, 1, { l: 200, a: 100 })
    expect(cg.chapasPorPeca).toBe(3)
    expect(cg.chapasFracao).toBe(3)
    expect(cg.chapasInteiras).toBe(3)
    expect(Number.isFinite(cg.chapasFracao)).toBe(true)
    expect(cg.aviso).not.toBeNull()
  })
  it('qtd 0', () => {
    const r = encaixeChapa({ l: 60, a: 40 }, 0, { l: 200, a: 100 })
    expect(r.chapasFracao).toBe(0)
    expect(r.chapasInteiras).toBe(0)
    expect(r.aviso).toBeNull()
  })
})

describe('encaixeFolha', () => {
  it('cartão 9x5 em A4', () => {
    const f = encaixeFolha({ l: 9, a: 5 }, 100, { l: 21, a: 29.7 }, semOp)
    expect(f.porFolha).toBe(12)
    expect(f.folhas).toBe(9)
    expect(f.girada).toBe(true)
  })
  it('adesivo 6x6 com margem e espaço', () => {
    const ad = encaixeFolha({ l: 6, a: 6 }, 50, { l: 21, a: 29.7 }, { margemCm: 1, espacoCm: 0.4, sangriaCm: 0 })
    expect(ad.porFolha).toBe(12)
    expect(ad.folhas).toBe(5)
  })
  it('não cabe', () => {
    const r = encaixeFolha({ l: 30, a: 40 }, 1, { l: 21, a: 29.7 }, semOp)
    expect(r.aviso).toMatch(/Não cabe/)
    expect(r.porFolha).toBe(0)
    expect(r.folhas).toBe(0)
  })
  it('medida exata da folha cabe', () => {
    expect(encaixeFolha({ l: 21, a: 29.7 }, 1, { l: 21, a: 29.7 }, semOp).porFolha).toBe(1)
  })
  it('sangria cresce a peça', () => {
    const r = encaixeFolha({ l: 10, a: 10 }, 1, { l: 21, a: 29.7 }, { margemCm: 0, espacoCm: 0, sangriaCm: 0.5 })
    expect(r.desenho[0].l).toBe(11)
  })
  it('qtd 0', () => {
    const r = encaixeFolha({ l: 9, a: 5 }, 0, { l: 21, a: 29.7 }, semOp)
    expect(r.folhas).toBe(0)
    expect(r.aviso).toBeNull()
  })
})
