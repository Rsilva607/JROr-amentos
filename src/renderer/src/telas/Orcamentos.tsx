import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, FileText, FolderOpen, ListFilter, MessageCircle, Plus, Search } from 'lucide-react'
import { formatarNumero, formatarReais, normalizarBusca } from '@shared/dinheiro'
import { buscaCasaOs, formatarData, formatarOs, hojeLocal, linkWhatsapp, ROTULO_STATUS, validadeAte } from '@shared/orcamento'
import type { ItemListaOrcamento, ItemOrcamento, Orcamento, StatusOrcamento } from '@shared/orcamento'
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
  // espiar: cartão pequeno ao parar o mouse numa linha; lido sob demanda e guardado por id enquanto a tela está aberta
  const [espiar, setEspiar] = useState<{ linha: ItemListaOrcamento; o: Orcamento; top?: number; bottom?: number; left: number } | null>(null)
  const cache = useRef(new Map<number, Orcamento>())
  const relogio = useRef<number | undefined>(undefined)
  const sobre = useRef<number | null>(null)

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

  useEffect(() => () => clearTimeout(relogio.current), [])
  useEffect(() => {
    if (!espiar) return
    const fechar = (): void => { clearTimeout(relogio.current); sobre.current = null; setEspiar(null) }
    const tecla = (e: KeyboardEvent): void => { if (e.key === 'Escape') fechar() }
    // rolar dentro do próprio cartão (pedido com muitos itens) não fecha
    const rolar = (e: Event): void => { if (!(e.target instanceof Node && document.getElementById('orcs-espiar')?.contains(e.target))) fechar() }
    window.addEventListener('keydown', tecla)
    window.addEventListener('scroll', rolar, true)
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener('scroll', rolar, true) }
  }, [espiar])

  function entrarLinha(i: ItemListaOrcamento, tr: HTMLElement): void {
    if (ehCelular()) return
    clearTimeout(relogio.current)
    sobre.current = i.id
    relogio.current = window.setTimeout(async () => {
      // espiar é só um extra: se a leitura falhar, não mostra o cartão nem enche a tela de avisos de erro
      const o = cache.current.get(i.id) ?? await window.api.lerOrcamento(i.id).then((r) => (r.ok ? r.valor : undefined), () => undefined)
      if (!o || sobre.current !== i.id) return
      cache.current.set(i.id, o)
      const r = tr.getBoundingClientRect()
      // perto do pé da janela, abre para cima
      const pos = r.bottom > window.innerHeight * 0.6 ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }
      setEspiar({ linha: i, o, left: r.left + 72, ...pos })
    }, 450)
  }
  function sairLinha(): void {
    clearTimeout(relogio.current)
    sobre.current = null
    // um respiro para o mouse chegar ao cartão sem ele sumir
    relogio.current = window.setTimeout(() => setEspiar(null), 150)
  }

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
                  aria-describedby={espiar?.linha.id === i.id && i.id !== atualId ? 'orcs-espiar' : undefined}
                  onMouseEnter={(e) => entrarLinha(i, e.currentTarget)} onMouseLeave={sairLinha}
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

        {/* o selecionado já aparece no painel ao lado: não espia o mesmo */}
        {espiar && espiar.linha.id !== atualId && createPortal(
          <div id="orcs-espiar" className="orcs-espiar" role="dialog" aria-label={`Espiar orçamento nº ${formatarOs(espiar.linha.os)}`}
            style={{ top: espiar.top, bottom: espiar.bottom, left: espiar.left }}
            onMouseEnter={() => { clearTimeout(relogio.current); sobre.current = espiar.linha.id }} onMouseLeave={sairLinha}>
            <div className="orcs-cab"><span className="os-tag">{formatarOs(espiar.linha.os)}</span><span className={`st${CLASSE_ST[espiar.linha.status]}`}>{ROTULO_STATUS[espiar.linha.status]}</span></div>
            <b className="orcs-espiar-cli">{espiar.linha.clienteNome || 'sem nome'}</b>
            {espiar.o.itens.length > 0 && (
              <ul className="orcs-itens">
                {espiar.o.itens.map((it) => {
                  const q = it.entrada.quantidade ?? it.entrada.loteQtd ?? 1
                  return <li key={it.chave}><span>{formatarNumero(q, Number.isInteger(q) ? 0 : 2)} × {it.descricao}</span><span>{it.calculado.total === null ? '—' : formatarReais(it.calculado.total)}</span></li>
                })}
              </ul>
            )}
            <div className="orcs-dados">
              <span>Total</span><b data-testid="espiar-total">{formatarReais(espiar.linha.total)}</b>
              <span>Entrada</span><b>{formatarReais(Math.round((espiar.linha.total * espiar.o.entradaPct) / 100))}</b>
              <span>Restante</span><b>{formatarReais(espiar.linha.total - Math.round((espiar.linha.total * espiar.o.entradaPct) / 100))}</b>
              <span>Validade</span><b>{formatarData(validadeAte(espiar.o))}</b>
            </div>
            <button type="button" className="btn prim" onClick={() => onAbrir(espiar.linha.id)}><FolderOpen /> Abrir</button>
          </div>,
          document.body,
        )}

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
