import { formatarNumero, formatarReais } from './dinheiro'
import type { ItemOrcamento } from './orcamento'
import type { LinhaCusto } from './motor/componentes'
import type { EncaixeBobina, EncaixeChapa, EncaixeFolha } from './motor/encaixe'
import type { ItemCalculado, ItemEntrada } from './motor/item'

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')

export interface LinhaDetalhe { rotulo: string; calculo: string; valor: number }

/** "4 de 6 peças na chapa · aproveitamento 72%"; null sem encaixe utilizável (orçamentos antigos, bobina, peça maior que a chapa). */
export function textoEncaixe(item: ItemOrcamento): string | null {
  const e = item.calculado.encaixe
  const l = item.entrada.larguraCm
  const a = item.entrada.alturaCm
  if (!e || (e.tipo !== 'chapa' && e.tipo !== 'folha') || !(l && a) || !e.material.larguraCm || !e.material.alturaCm) return null
  const por = e.tipo === 'chapa' ? (e.resultado as EncaixeChapa).porChapa : (e.resultado as EncaixeFolha).porFolha
  if (!(por > 0)) return null
  const qtd = Math.min(item.entrada.quantidade ?? 1, por)
  const uso = Math.round(((por * l * a) / (e.material.larguraCm * e.material.alturaCm)) * 100)
  return `${num(qtd)} de ${por} peças na ${e.tipo} · aproveitamento ${uso}%`
}

const mdc = (a: number, b: number): number => (b === 0 ? a : mdc(b, a % b))

/** Peças ÷ peças por chapa em fração simples: "2/3 de chapa", "1 e 2/3 chapas", "1 chapa", "2 chapas". */
export function fracaoChapa(pecas: number, porChapa: number): string {
  const inteiras = Math.floor(pecas / porChapa)
  const resto = pecas % porChapa
  if (resto === 0) return `${inteiras} ${inteiras === 1 ? 'chapa' : 'chapas'}`
  const d = mdc(resto, porChapa)
  const f = `${resto / d}/${porChapa / d}`
  return inteiras === 0 ? `${f} de chapa` : `${inteiras} e ${f} chapas`
}

/**
 * Quantidade de uma linha de custo para exibir: a chapa do encaixe sai em fração ("2/3 de chapa");
 * sem encaixe (orçamentos antigos, peça maior que a chapa) fica o número ("0,667 chapa").
 */
export function quantidadeLinha(l: LinhaCusto, encaixe: ItemCalculado['encaixe'] | undefined): string {
  if (l.unidade === 'chapa' && encaixe?.tipo === 'chapa' && l.materialId === encaixe.material.id) {
    const por = (encaixe.resultado as EncaixeChapa).porChapa
    const pecas = Math.round(l.quantidade * por)
    if (por > 0 && pecas > 0 && Math.abs(pecas / por - l.quantidade) < 1e-9) return fracaoChapa(pecas, por)
  }
  return `${num(l.quantidade)} ${l.unidade}`
}

/** Linhas de custo prontas para exibir (valor em centavos). Nunca recalcula: só descreve o que foi gravado. */
export function linhasDetalhe(item: ItemOrcamento): LinhaDetalhe[] {
  const linhas = item.calculado.linhas ?? []
  const enc = textoEncaixe(item)
  const idEncaixe = item.calculado.encaixe?.material.id
  return linhas.map((l) => {
    if (l.terceirizado) return { rotulo: l.rotulo, calculo: 'cobrado pelo fornecedor', valor: Math.round(l.custo) }
    const unit = l.quantidade > 0 ? formatarReais(Math.round(l.custo / l.quantidade)) : null
    const base = unit === null ? '' : `${quantidadeLinha(l, item.calculado.encaixe)} × ${unit}`
    const calculo = enc && l.materialId === idEncaixe && l.materialId !== null ? `${enc} · ${base}` : base
    return { rotulo: l.rotulo, calculo, valor: Math.round(l.custo) }
  })
}

/** Texto do cálculo da mão de obra: "154% sobre o material" ou, se o preço foi digitado, "preço digitado · equivale a N%". */
export function textoMaoDeObra(item: ItemOrcamento): string {
  const c = item.calculado
  if (c.ajustadoManualmente) {
    return c.material > 0 ? `preço digitado · equivale a ${Math.round((c.maoDeObra / c.material) * 100)}%` : 'preço digitado'
  }
  return typeof c.maoDeObraPct === 'number' ? `${num(c.maoDeObraPct)}% sobre o material` : ''
}

/** Custo (centavos) do acabamento pelo nome: soma das linhas sem material com esse rótulo; null se não houver. */
export function custoAcabamento(item: ItemCalculado, nome: string): number | null {
  const ls = item.linhas.filter((l) => l.materialId === null && l.rotulo === nome)
  return ls.length > 0 ? ls.reduce((s, l) => s + l.custo, 0) : null
}

/** Preço (centavos) por m²: total ÷ (largura × altura × quantidade); null sem medida, quantidade ou preço. */
export function precoPorM2(e: ItemEntrada, total: number | null): number | null {
  const { larguraCm: l, alturaCm: a, quantidade: q } = e
  if (total === null || !(l && l > 0 && a && a > 0 && q && q > 0)) return null
  return Math.round(total / ((l * a / 10000) * q))
}

/** % do material usado pelas peças (área das peças ÷ área de material gasta), 0–100; null sem medida. */
export function aproveitamentoPct(e: ItemEntrada, enc: NonNullable<ItemCalculado['encaixe']>): number | null {
  const { larguraCm: l, alturaCm: a, quantidade: q } = e
  const L = enc.material.larguraCm ?? 0
  const A = enc.material.alturaCm ?? 0
  if (!(l && a && q && L > 0)) return null
  const usada = enc.tipo === 'bobina' ? L * (enc.resultado as EncaixeBobina).comprimentoCm
    : enc.tipo === 'chapa' ? (enc.resultado as EncaixeChapa).chapasFracao * L * A
      : (enc.resultado as EncaixeFolha).folhas * L * A
  if (!(usada > 0)) return null
  return Math.max(0, Math.min(100, Math.round((l * a * q / usada) * 100)))
}

/** Percentual com 0 casa: "59%". */
export function porcentagem(parte: number, todo: number): string {
  return todo > 0 ? `${Math.round((parte / todo) * 100)}%` : '0%'
}
