import { useEffect, useMemo, useState } from 'react'
import { Copy, FileText, FolderOpen, ListFilter, MessageCircle, Plus, Search } from 'lucide-react'
import { formatarNumero, formatarReais, normalizarBusca } from '@shared/dinheiro'
import { buscaCasaOs, formatarData, formatarOs, hojeLocal, linkWhatsapp, ROTULO_STATUS } from '@shared/orcamento'
import type { ItemListaOrcamento, ItemOrcamento, StatusOrcamento } from '@shared/orcamento'
import { rotuloDia } from '@shared/visual'
import { useAviso } from '../aviso'
import { CLASSE_ST, ehCelular } from '../comum'
import type { OpcoesAbrir } from '../comum'
import { Avatar } from '../componentes/Visual'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'
import { duplicarEAbrir } from '../duplicar'
import { useLista } from '../useLista'

type Filtro = 'todos' | StatusOrcamento
const FILTROS: { id: Filtro; rotulo: string }[] = [
  { id: 'todos', rotulo: 'Todos' }, { id: 'aguardando', rotulo: 'Aguardando' }, { id: 'producao', rotulo: 'Em produção' },
  { id: 'entregue', rotulo: 'Entregues' }, { id: 'cancelado', rotulo: 'Cancelados' },
]
const PONTO: Record<StatusOrcamento, string> = { aguardando: 'var(--y)', producao: 'var(--c)', entregue: 'var(--ok)', cancelado: 'var(--texto3)' }

export default function Orcamentos({ onNovo, onAbrir }: { onNovo: () => void; onAbrir: (id: number, opcoes?: OpcoesAbrir) => void }): React.JSX.Element {
  const { chamar, tentar, avisar } = useAviso()
  const { lista, carregando } = useLista<ItemListaOrcamento>(() => window.api.listarOrcamentos())
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [selecionado, setSelecionado] = useState<number | null>(null)
  const [detalhe, setDetalhe] = useState<{ id: number; itens: ItemOrcamento[] } | null>(null)
  const hoje = hojeLocal()

  const q = normalizarBusca(busca)
  const visiveis = useMemo(
    () => lista.filter((i) => (filtro === 'todos' || i.status === filtro)
      && (q === '' || normalizarBusca(i.clienteNome).includes(q) || buscaCasaOs(i.os, q))),
    [lista, q, filtro],
  )
  // sem seleção válida na lista filtrada, vale a primeira linha
  const atual = visiveis.find((i) => i.id === selecionado) ?? visiveis[0] ?? null
  const atualId = atual?.id ?? null

  useEffect(() => {
    document.querySelector<HTMLElement>('.lista-orc tr.sel')?.scrollIntoView?.({ block: 'nearest' })
  }, [atualId])

  // itens do selecionado para o painel; resposta de uma seleção antiga é descartada
  useEffect(() => {
    if (atualId === null) return
    let vivo = true
    void (async () => {
      const o = await chamar(window.api.lerOrcamento(atualId))
      if (vivo && o) setDetalhe({ id: atualId, itens: o.itens })
    })()
    return () => { vivo = false }
  }, [atualId, chamar])
  const itens = detalhe && detalhe.id === atualId ? detalhe.itens : null

  function contagem(f: Filtro): number {
    return f === 'todos' ? lista.length : lista.filter((i) => i.status === f).length
  }

  function duplicar(): Promise<void> {
    return atual ? duplicarEAbrir(chamar, atual, onAbrir) : Promise.resolve()
  }

  async function whatsapp(o: ItemListaOrcamento): Promise<void> {
    const url = linkWhatsapp(o.telefone, '')
    if (url === null) { avisar('atencao', 'Informe o WhatsApp do cliente com DDD'); return }
    await tentar(window.sistema.abrirWhatsapp(url))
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

  const rotuloAtual = atual ? rotuloDia(atual.data, hoje) : ''

  return (
    <>
      <div className="topo">
        <h1>Orçamentos <span className="orcs-cont">· {lista.length} {lista.length === 1 ? 'orçamento' : 'orçamentos'}</span></h1>
        <div className="acoes">
          <button type="button" className="btn prim" onClick={onNovo}><Plus /> Novo orçamento <span className="kbd">Ctrl+N</span></button>
        </div>
      </div>
      <div className="orcs-grade">
        <section className="cartao lista-orc" onKeyDown={tecla}>
          <div className="orcs-barra">
            <div className="busca-grande">
              <Search aria-hidden />
              <input type="search" autoFocus placeholder="Buscar por cliente ou número da OS" aria-label="Buscar orçamento" title="Ctrl+F"
                value={busca} onChange={(e) => { setBusca(e.target.value); setSelecionado(null) }} />
            </div>
            <div className="filtros" role="group" aria-label="Filtrar por status">
              {FILTROS.map((f) => (
                <button key={f.id} type="button" className={`chip${filtro === f.id ? ' on' : ''}`} aria-pressed={filtro === f.id}
                  onClick={() => { setFiltro(f.id); setSelecionado(null) }}>
                  {f.id !== 'todos' && <span className="orcs-ponto" style={{ background: PONTO[f.id] }} aria-hidden />}
                  {f.rotulo}<span className="q" aria-hidden>{contagem(f.id)}</span>
                </button>
              ))}
            </div>
          </div>
          <table aria-label="Orçamentos">
            <thead>
              <tr><th style={{ width: 64 }}>Nº</th><th style={{ width: 110 }}>Data</th><th>Cliente</th><th>Atendente</th><th className="n">Total</th><th style={{ width: 130 }}>Status</th></tr>
            </thead>
            <tbody className={carregando ? undefined : 'chega'}>
              {visiveis.map((i, k) => (
                <tr key={i.id} className={`clic${atual?.id === i.id ? ' sel' : ''}`} aria-selected={atual?.id === i.id}
                  onClick={() => { if (ehCelular()) onAbrir(i.id); else setSelecionado(i.id) }} onDoubleClick={() => onAbrir(i.id)}>
                  <td className="orcs-num"><span className="os-tag">{formatarOs(i.os)}</span></td>
                  <td className="orcs-data">{formatarData(i.data).slice(0, 5)}<small>{rotuloDia(i.data, hoje)}</small></td>
                  <td className="orcs-cli-td">
                    <span className="orcs-cli">
                      <Avatar nome={i.clienteNome} indice={k} tamanho={30} />
                      {i.clienteNome ? <b>{i.clienteNome}</b> : <span className="fraco">sem nome</span>}
                    </span>
                  </td>
                  <td>{i.atendente}</td>
                  <td className="n orcs-tot">{formatarReais(i.total)}</td>
                  <td><span className={`st${CLASSE_ST[i.status]}`}>{ROTULO_STATUS[i.status]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {carregando && <Carregando />}
          {!carregando && visiveis.length === 0 && (
            lista.length === 0
              ? (
                <Vazio icone={FileText} tintas titulo="Nenhum orçamento ainda" texto="Os orçamentos que você fizer aparecem aqui, do mais novo para o mais antigo.">
                  <button type="button" className="btn prim" onClick={onNovo}><Plus /> Novo orçamento <span className="kbd">Ctrl+N</span></button>
                </Vazio>
              )
              : busca.trim() !== ''
                ? <NadaEncontrado termo={busca} onLimpar={() => setBusca('')} />
                : <Vazio pequeno icone={ListFilter} titulo="Nada com estes filtros" texto="Troque o filtro para ver outros orçamentos." />
          )}
        </section>

        {atual && (
          <aside className="cartao orcs-painel" aria-label="Orçamento selecionado">
            <div className="orcs-cab"><span className="orcs-nro">Orçamento nº {formatarOs(atual.os)}</span><span className={`st${CLASSE_ST[atual.status]}`}>{ROTULO_STATUS[atual.status]}</span></div>
            <h3>{atual.clienteNome || 'sem nome'}</h3>
            <div className="orcs-dados">
              <span>Data</span><b>{formatarData(atual.data)}{rotuloAtual && ` (${rotuloAtual})`}</b>
              <span>Atendente</span><b>{atual.atendente || '—'}</b>
              <span>WhatsApp</span><b>{atual.telefone || '—'}</b>
            </div>
            {itens && itens.length > 0 && (
              <ul className="orcs-itens">
                {itens.map((it) => (
                  <li key={it.chave}><span>{it.descricao}</span><span>{it.calculado.total === null ? '—' : formatarNumero(it.calculado.total / 100, 2)}</span></li>
                ))}
              </ul>
            )}
            <div className="orcs-totalbox"><span className="lbl">Total</span><b data-testid="painel-total">{formatarReais(atual.total)}</b></div>
            <div className="orcs-acoes">
              <button type="button" className="btn prim" onClick={() => onAbrir(atual.id)}><FolderOpen /> Abrir orçamento</button>
              <button type="button" className="btn" onClick={() => void duplicar()}><Copy /> Duplicar</button>
              <button type="button" className="btn orcs-zap" onClick={() => void whatsapp(atual)}><MessageCircle /> WhatsApp</button>
            </div>
            <div className="orcs-dica">↑ ↓ para escolher · Enter para abrir</div>
          </aside>
        )}
      </div>
    </>
  )
}
