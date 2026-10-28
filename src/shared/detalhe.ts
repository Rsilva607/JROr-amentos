import { formatarNumero, formatarReais } from './dinheiro'
import type { ItemOrcamento } from './orcamento'
import type { EncaixeChapa, EncaixeFolha } from './motor/encaixe'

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

/** Linhas de custo prontas para exibir (valor em centavos). Nunca recalcula: só descreve o que foi gravado. */
export function linhasDetalhe(item: ItemOrcamento): LinhaDetalhe[] {
  const linhas = item.calculado.linhas ?? []
  const enc = textoEncaixe(item)
  const idEncaixe = item.calculado.encaixe?.material.id
  return linhas.map((l) => {
    const unit = l.quantidade > 0 ? formatarReais(Math.round(l.custo / l.quantidade)) : null
    const base = unit === null ? '' : `${num(l.quantidade)} ${l.unidade} × ${unit}`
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

/** Percentual com 0 casa: "59%". */
export function porcentagem(parte: number, todo: number): string {
  return todo > 0 ? `${Math.round((parte / todo) * 100)}%` : '0%'
}
