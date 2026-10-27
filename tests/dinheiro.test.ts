import { describe, it, expect } from 'vitest'
import {
  formatarReais,
  formatarNumero,
  lerNumero,
  lerReais,
  arredondarPreco,
  normalizarBusca
} from '@shared/dinheiro'

describe('formatarReais', () => {
  it('formata centavos em pt-BR', () => {
    expect(formatarReais(173950)).toBe('R$ 1.739,50')
    expect(formatarReais(5)).toBe('R$ 0,05')
  })
  it('formata negativos', () => {
    expect(formatarReais(-100)).toBe('-R$ 1,00')
  })
})

describe('formatarNumero', () => {
  it('formata com casas decimais padrão 2', () => {
    expect(formatarNumero(1234.56)).toBe('1.234,56')
  })
  it('respeita número de casas informado', () => {
    expect(formatarNumero(1.5, 0)).toBe('2')
    expect(formatarNumero(1.5, 3)).toBe('1,500')
  })
})

describe('lerNumero com zero à esquerda e três casas', () => {
  it('não trata 0.500 como milhar', () => {
    expect(lerNumero('0.500')).toBe(0.5)
    expect(lerNumero('0.250')).toBe(0.25)
    expect(lerNumero('1.500')).toBe(1500)
  })
})

describe('lerNumero', () => {
  it('lê formato brasileiro', () => {
    expect(lerNumero('1,5')).toBe(1.5)
    expect(lerNumero('1.234,56')).toBe(1234.56)
    expect(lerNumero('R$ 60')).toBe(60)
    expect(lerNumero(' 12 ')).toBe(12)
  })
  it('lê sem vírgula como número simples', () => {
    expect(lerNumero('1234')).toBe(1234)
  })
  it('ponto sem vírgula é milhar só no padrão de grupos de 3 dígitos', () => {
    expect(lerNumero('1.234')).toBe(1234)
    expect(lerNumero('1.500')).toBe(1500)
    expect(lerNumero('12.345.678')).toBe(12345678)
    expect(lerNumero('1.5')).toBe(1.5)
    expect(lerNumero('0.25')).toBe(0.25)
  })
  it('aceita vírgula final', () => {
    expect(lerNumero('1,')).toBe(1)
  })
  it('retorna null para texto inválido ou vazio', () => {
    expect(lerNumero('abc')).toBeNull()
    expect(lerNumero('')).toBeNull()
  })
})

describe('lerReais', () => {
  it('converte reais em centavos', () => {
    expect(lerReais('R$ 60')).toBe(6000)
    expect(lerReais('abc')).toBeNull()
  })
})

describe('arredondarPreco', () => {
  it('arredonda para o múltiplo mais próximo do passo', () => {
    expect(arredondarPreco(5993, 100)).toBe(6000)
    expect(arredondarPreco(25007, 100)).toBe(25000)
  })
  it('passo 0 não arredonda', () => {
    expect(arredondarPreco(5993, 0)).toBe(5993)
  })
})

describe('normalizarBusca', () => {
  it('minúsculas, sem acento, espaços colapsados', () => {
    expect(normalizarBusca('  Cartão  de VISITA')).toBe('cartao de visita')
    expect(normalizarBusca('Lôna')).toContain('lona')
  })
})
