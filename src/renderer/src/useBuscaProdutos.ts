import { useEffect, useMemo, useRef, useState } from 'react'
import { normalizarBusca } from '@shared/dinheiro'
import { calcularItem } from '@shared/motor/item'
import type { ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Cadastro, Produto } from '@shared/motor/tipos'
import { itemVazio } from './cadastro'

/** Busca de produtos (sem acento/maiúsculas, favoritos primeiro; `ordem` vem antes, se houver) com destaque por ↑/↓ e Enter. */
export function useBuscaProdutos(
  produtos: Produto[], aoEscolher: (p: Produto) => void, filtro?: (p: Produto) => boolean, ordem?: (a: Produto, b: Produto) => number,
): {
  busca: string; setBusca: (b: string) => void; destaque: number; setDestaque: (i: number) => void
  visiveis: Produto[]; tecla: (e: React.KeyboardEvent) => void; refLinha: (i: number) => (el: HTMLTableRowElement | null) => void
} {
  const [busca, setBuscaTexto] = useState('')
  const [destaque, setDestaque] = useState(0)
  const linhas = useRef<Map<number, HTMLTableRowElement>>(new Map())

  const visiveis = useMemo(() => {
    const q = normalizarBusca(busca)
    return produtos
      .filter((p) => p.ativo && (!filtro || filtro(p)) && (normalizarBusca(p.nome).includes(q) || normalizarBusca(p.categoria).includes(q)))
      .sort((a, b) => (ordem?.(a, b) ?? 0) || Number(b.favorito) - Number(a.favorito) || a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [produtos, busca, filtro, ordem])

  function tecla(e: React.KeyboardEvent): void {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const i = Math.max(0, Math.min(visiveis.length - 1, destaque + (e.key === 'ArrowDown' ? 1 : -1)))
      setDestaque(i)
      linhas.current.get(i)?.scrollIntoView?.({ block: 'nearest' })
    } else if (e.key === 'Enter' && visiveis[destaque]) {
      e.preventDefault()
      aoEscolher(visiveis[destaque])
    }
  }
  const refLinha = (i: number) => (el: HTMLTableRowElement | null): void => {
    if (el) linhas.current.set(i, el); else linhas.current.delete(i)
  }
  return { busca, setBusca: (b) => { setBuscaTexto(b); setDestaque(0) }, destaque, setDestaque, visiveis, tecla, refLinha }
}

/** Preço do item recalculado pelo motor, com 150 ms de espera a cada mudança. */
export function useCalculoItem(valor: ItemEntrada | null, cadastro: Cadastro): [ItemCalculado | null, (r: ItemCalculado | null) => void] {
  const [resultado, setResultado] = useState<ItemCalculado | null>(null)
  useEffect(() => {
    if (!valor) return
    const t = setTimeout(() => {
      try { setResultado(calcularItem(valor, cadastro)) } catch (e) { setResultado(itemVazio([e instanceof Error ? e.message : String(e)])) }
    }, 150)
    return () => clearTimeout(t)
  }, [valor, cadastro])
  return [resultado, setResultado]
}
