import { formatarNumero, formatarReais } from '@shared/dinheiro'
import type { Material, Produto, TipoMaterial } from '@shared/motor/tipos'

export const NOMES_TIPO: Record<TipoMaterial, string> = {
  bobina: 'Bobina', chapa: 'Chapa', folha: 'Folha', barra: 'Barra', unidade: 'Unidade', area: 'Por m²', lote: 'Lote',
}

/** Unidade natural de exibição do custo; bobina é guardada por cm e exibida por metro. */
export function unidadeExibicao(tipo: TipoMaterial): { fator: number; sufixo: string } {
  switch (tipo) {
    case 'bobina': return { fator: 100, sufixo: '/m' }
    case 'area': return { fator: 1, sufixo: '/m²' }
    case 'chapa': return { fator: 1, sufixo: '/chapa' }
    case 'folha': return { fator: 1, sufixo: '/folha' }
    case 'barra': return { fator: 1, sufixo: '/barra' }
    default: return { fator: 1, sufixo: '/un.' }
  }
}

function positivo(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0
}

type Dados = Pick<Material, 'tipo' | 'custoCompra' | 'qtdCompra' | 'larguraCm' | 'alturaCm' | 'lotes'>

/** Frase com o custo unitário calculado do material; null se faltarem dados. */
export function descreverCusto(m: Dados): string | null {
  if (m.tipo === 'lote') {
    const l = m.lotes[0]
    if (!l || !positivo(l.quantidade)) return null
    return `${formatarReais(l.custo)} por ${formatarNumero(l.quantidade, 0)} un.`
  }
  if (!positivo(m.qtdCompra) || !Number.isFinite(m.custoCompra)) return null
  const unit = m.custoCompra / m.qtdCompra
  switch (m.tipo) {
    case 'bobina': return `${formatarReais(unit * 100)} por metro linear`
    case 'area': return `${formatarReais(unit)}/m²`
    case 'unidade': return `${formatarReais(unit)} por unidade`
    case 'folha': return `${formatarReais(unit)} por folha`
    case 'chapa': {
      if (!positivo(m.larguraCm) || !positivo(m.alturaCm)) return `${formatarReais(unit)} por chapa`
      return `${formatarReais(unit)} por chapa (${formatarReais(unit / ((m.larguraCm * m.alturaCm) / 10000))}/m²)`
    }
    case 'barra': {
      if (!positivo(m.larguraCm)) return `${formatarReais(unit)} por barra`
      return `${formatarReais(unit)} por barra (${formatarReais(unit / (m.larguraCm / 100))}/m)`
    }
  }
}

export function dataBr(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/** Prévia curta do custo do material do 1º componente do produto ("R$ 26,00/m²", "1.000 un: R$ 55,00"); "—" se não houver. */
export function custoBase(produto: Pick<Produto, 'componentes'>, materiais: Material[]): string {
  const comp = produto.componentes[0]
  const m = comp ? materiais.find((x) => x.id === comp.materialId) : undefined
  if (!m) return '—'
  if (m.tipo === 'lote') {
    const menor = [...m.lotes].filter((l) => positivo(l.quantidade)).sort((a, b) => a.quantidade - b.quantidade)[0]
    return menor ? `${formatarNumero(menor.quantidade, 0)} un: ${formatarReais(menor.custo)}` : '—'
  }
  if (!positivo(m.qtdCompra) || !Number.isFinite(m.custoCompra)) return '—'
  const unit = m.custoCompra / m.qtdCompra
  switch (m.tipo) {
    case 'bobina': return `${formatarReais(unit * 100)}/m`
    case 'area': return `${formatarReais(unit)}/m²`
    case 'chapa':
      return positivo(m.larguraCm) && positivo(m.alturaCm)
        ? `${formatarReais(unit / ((m.larguraCm * m.alturaCm) / 10000))}/m²` : `${formatarReais(unit)}/chapa`
    case 'folha': return `${formatarReais(unit)}/folha`
    case 'barra': return `${formatarReais(unit)}/barra`
    default: return `${formatarReais(unit)}/un`
  }
}
