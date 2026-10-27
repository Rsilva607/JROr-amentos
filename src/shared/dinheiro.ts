/** Dinheiro em centavos inteiros (ver global-constraints). Alias local até src/shared/motor/tipos.ts existir. */
export type Centavos = number

function agruparMilhares(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** 1234.5 -> "1.234,50" (casas padrão 2). */
export function formatarNumero(n: number, casas = 2): string {
  const negativo = n < 0
  const [inteiro, decimal] = Math.abs(n).toFixed(casas).split('.')
  const corpo = agruparMilhares(inteiro) + (decimal !== undefined ? ',' + decimal : '')
  return (negativo ? '-' : '') + corpo
}

/** 173950 -> "R$ 1.739,50"; -100 -> "-R$ 1,00". */
export function formatarReais(c: Centavos): string {
  const negativo = c < 0
  return (negativo ? '-' : '') + 'R$ ' + formatarNumero(Math.abs(c) / 100, 2)
}

const NUMERO_VALIDO = /^-?(\d+\.?\d*|\.\d+)$/
/** Ponto sem vírgula é milhar só neste padrão (ex.: "1.234", "12.345.678"). */
const MILHAR_SEM_VIRGULA = /^\d{1,3}(\.\d{3})+$/

/**
 * Lê número digitado em pt-BR. Retorna null se vazio ou inválido.
 * Com vírgula: "." é separador de milhar e "," é decimal ("1.234,56" -> 1234.56).
 * Sem vírgula: o texto é lido como número simples.
 */
export function lerNumero(texto: string): number | null {
  let t = texto.replace(/R\$/g, '').replace(/\s+/g, '')
  if (t === '') return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (MILHAR_SEM_VIRGULA.test(t)) t = t.replace(/\./g, '')
  if (!NUMERO_VALIDO.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** "R$ 60" -> 6000 centavos. Retorna null se não for número. */
export function lerReais(texto: string): Centavos | null {
  const n = lerNumero(texto)
  return n === null ? null : Math.round(n * 100)
}

/** Arredonda ao múltiplo mais próximo de `passo`. Passo 0 não arredonda. */
export function arredondarPreco(c: Centavos, passo: Centavos): Centavos {
  if (passo === 0) return c
  return Math.round(c / passo) * passo
}

/** Minúsculas, sem acentos, espaços colapsados. Para busca. */
export function normalizarBusca(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}
