import { useEffect, useMemo, useState } from 'react'
import { Copy, FolderOpen, Plus, Search } from 'lucide-react'
import { formatarReais, normalizarBusca } from '@shared/dinheiro'
import { formatarData } from '@shared/orcamento'
import type { ItemListaOrcamento, StatusOrcamento } from '@shared/orcamento'
import { useAviso } from '../aviso'
import { Topo } from '../ui'
import { useLista } from '../useLista'

export const ROTULO_STATUS: Record<StatusOrcamento, string> = {
  aguardando: 'Aguardando', producao: 'Em produção', entregue: 'Entregue', cancelado: 'Cancelado',
}

export default function Orcamentos({ onNovo, onAbrir }: { onNovo: () => void; onAbrir: (id: number) => void }): React.JSX.Element {
  const { chamar } = useAviso()
  const { lista, carregando } = useLista<ItemListaOrcamento>(() => window.api.listarOrcamentos())
  const [busca, setBusca] = useState('')
  const [selecionado, setSelecionado] = useState<number | null>(null)

  const q = normalizarBusca(busca)
  const visiveis = useMemo(
    () => lista.filter((i) => q === '' || normalizarBusca(i.clienteNome).includes(q) || String(i.os).includes(q)),
    [lista, q],
  )
  // sem seleção válida na lista filtrada, vale a primeira linha
  const atual = visiveis.find((i) => i.id === selecionado) ?? visiveis[0] ?? null

  useEffect(() => {
    document.querySelector<HTMLElement>('.lista-orc tr.sel')?.scrollIntoView?.({ block: 'nearest' })
  }, [atual?.id])

  async function duplicar(): Promise<void> {
    if (!atual) return
    const novo = await chamar(window.api.duplicarOrcamento(atual.id))
    if (novo !== undefined) onAbrir(novo)
  }

  function tecla(e: React.KeyboardEvent): void {
    if ((e.target as HTMLElement).tagName === 'BUTTON') return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const i = atual ? visiveis.indexOf(atual) : 0
      const n = Math.max(0, Math.min(visiveis.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))
      if (visiveis[n]) setSelecionado(visiveis[n].id)
    } else if (e.key === 'Enter' && atual) {
      e.preventDefault()
      onAbrir(atual.id)
    }
  }

  return (
    <>
      <Topo titulo="Orçamentos">
        <button type="button" className="btn" disabled={!atual} onClick={() => atual && onAbrir(atual.id)}><FolderOpen /> Abrir</button>
        <button type="button" className="btn" disabled={!atual} onClick={() => void duplicar()}><Copy /> Duplicar</button>
        <button type="button" className="btn prim" onClick={onNovo}><Plus /> Novo orçamento</button>
      </Topo>
      <section className="cartao lista-orc" onKeyDown={tecla}>
        <div className="barra">
          <div className="busca-icone">
            <Search aria-hidden />
            <input type="search" autoFocus placeholder="Buscar por cliente ou número da OS…" aria-label="Buscar orçamento"
              value={busca} onChange={(e) => { setBusca(e.target.value); setSelecionado(null) }} />
          </div>
        </div>
        <table>
          <thead>
            <tr><th style={{ width: 72 }}>OS</th><th style={{ width: 110 }}>Data</th><th>Cliente</th><th>Atendente</th><th className="n">Total</th><th style={{ width: 130 }}>Status</th></tr>
          </thead>
          <tbody>
            {visiveis.map((i) => (
              <tr key={i.id} className={`clic${atual?.id === i.id ? ' sel' : ''}`} aria-selected={atual?.id === i.id}
                onClick={() => setSelecionado(i.id)} onDoubleClick={() => onAbrir(i.id)}>
                <td><b>{i.os}</b></td>
                <td>{formatarData(i.data)}</td>
                <td>{i.clienteNome || <span className="fraco">sem nome</span>}</td>
                <td>{i.atendente}</td>
                <td className="n">{formatarReais(i.total)}</td>
                <td><span className={`st st-${i.status}`}>{ROTULO_STATUS[i.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!carregando && visiveis.length === 0 && (
          <div className="vazio">{lista.length === 0 ? 'Nenhum orçamento ainda. Clique em Novo orçamento para começar.' : 'Nenhum orçamento encontrado.'}</div>
        )}
      </section>
    </>
  )
}
