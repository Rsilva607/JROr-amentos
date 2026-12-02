import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Copy, IdCard, MapPin, MessageCircle, Pencil, Phone, Plus, Search, Users } from 'lucide-react'
import { formatarReais, normalizarBusca } from '@shared/dinheiro'
import { formatarData, formatarOs, hojeLocal, linkWhatsapp, numerosCliente, ROTULO_STATUS } from '@shared/orcamento'
import type { Cliente, ItemListaOrcamento } from '@shared/orcamento'
import { diasEntre, haQuanto } from '@shared/visual'
import { useAviso } from '../aviso'
import { duplicarEAbrir } from '../duplicar'
import { Dialogo } from '../ui'
import { CLASSE_ST, mostrarNoCelular } from '../comum'
import type { OpcoesAbrir } from '../comum'
import { Avatar, Progresso } from '../componentes/Visual'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'

type ClienteLista = Cliente & { orcamentos: number }

const VAZIO: Cliente = { id: null, nome: '', documento: '', telefone: '', rua: '', numero: '', bairro: '', cidade: '' }
/** Só os campos do Cliente: a contagem de orçamentos da lista não vai para o orçamento nem para o cadastro. */
function limpo(c: ClienteLista): Cliente {
  return { id: c.id, nome: c.nome, documento: c.documento, telefone: c.telefone, rua: c.rua, numero: c.numero, bairro: c.bairro, cidade: c.cidade }
}
const digitos = (s: string): string => s.replace(/\D/g, '')

function enderecoDe(c: Cliente): string {
  const rua = [c.rua, c.numero].filter((x) => x.trim() !== '').join(', ')
  return [rua, c.bairro, c.cidade].filter((x) => x.trim() !== '').join(' · ')
}

const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`
/** Primeira letra do nome, sem acento ("Érika" → "E"). */
const letraDe = (nome: string): string => (nome.trim()[0] ?? '').normalize('NFD')[0]?.toUpperCase() ?? ''

/** "cliente desde março de 2026 · 3 orçamentos", a partir do orçamento mais antigo. */
function desdeDe(itens: ItemListaOrcamento[]): string {
  const [a, m] = itens.map((o) => o.data).sort()[0].split('-').map(Number)
  return `cliente desde ${MES_LONGO[m - 1]} de ${a} · ${plural(itens.length, 'orçamento', 'orçamentos')}`
}

function rotuloDocumento(doc: string): string {
  const n = digitos(doc).length
  return n === 14 ? 'CNPJ' : n === 11 ? 'CPF' : 'CPF/CNPJ'
}

/** Clientes seguidos com a mesma primeira letra ficam no mesmo grupo. */
function porLetra(lista: ClienteLista[]): { letra: string; clientes: ClienteLista[] }[] {
  const grupos: { letra: string; clientes: ClienteLista[] }[] = []
  for (const c of lista) {
    const letra = letraDe(c.nome)
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.letra === letra) ultimo.clientes.push(c)
    else grupos.push({ letra, clientes: [c] })
  }
  return grupos
}

function Campo({ rotulo, valor, onChange, dica, autoFocus }: {
  rotulo: string; valor: string; onChange: (v: string) => void; dica?: string; autoFocus?: boolean
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} type="text" value={valor} placeholder={dica} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export default function Clientes({ onAbrir, onNovoOrcamento }: {
  onAbrir: (id: number, opcoes?: OpcoesAbrir) => void; onNovoOrcamento: (cliente: Cliente) => void
}): React.JSX.Element {
  const { chamar, tentar, avisar } = useAviso()
  // só vira "carregado" se a carga deu certo: com falha o aviso já apareceu e não faz sentido dizer que não há clientes
  const [lista, setLista] = useState<ClienteLista[]>([])
  const [carregado, setCarregado] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const recarregar = useCallback(async () => {
    const v = await chamar(window.api.listarClientes(''), { leitura: true })
    if (v) { setLista(v); setCarregado(true) }
    setCarregando(false)
  }, [chamar])
  useEffect(() => { void recarregar() }, [recarregar])
  const [busca, setBusca] = useState('')
  const [selecionado, setSelecionado] = useState<number | null>(null)
  const [historico, setHistorico] = useState<{ id: number; itens: ItemListaOrcamento[] } | null>(null)
  const [edit, setEdit] = useState<Cliente | null>(null)
  const [existente, setExistente] = useState<Cliente | null>(null)
  const ocupado = useRef(false)

  const q = normalizarBusca(busca).trim()
  const dig = digitos(q)
  const visiveis = useMemo(
    () => (q === '' ? lista : lista.filter((c) => normalizarBusca(c.nome).includes(q)
      || (dig !== '' && (digitos(c.telefone).includes(dig) || digitos(c.documento).includes(dig))))),
    [lista, q, dig],
  )
  const atual = visiveis.find((c) => c.id === selecionado) ?? visiveis[0] ?? null
  const atualId = atual?.id ?? null

  // histórico do cliente da ficha; só vale se a carga deu certo (senão não mostra "nenhum orçamento")
  const [recarga, setRecarga] = useState(0)
  useEffect(() => {
    if (atualId === null) { setHistorico(null); return }
    let vivo = true
    void (async () => {
      const itens = await chamar(window.api.orcamentosDoCliente(atualId))
      if (vivo && itens !== undefined) setHistorico({ id: atualId, itens })
    })()
    return () => { vivo = false }
  }, [atualId, recarga, chamar])

  const itens = historico && historico.id === atualId ? historico.itens : null
  const numeros = useMemo(() => (itens ? numerosCliente(itens) : null), [itens])

  function fechar(): void { setEdit(null); setExistente(null) }

  async function gravar(c: Cliente): Promise<void> {
    if (ocupado.current) return
    ocupado.current = true
    try {
      const id = await chamar(window.api.salvarCliente({ ...c, nome: c.nome.trim() }))
      if (id === undefined) return
      fechar()
      setBusca(''); setSelecionado(id); setRecarga((n) => n + 1)
      await recarregar()
    } finally { ocupado.current = false }
  }
  async function salvar(): Promise<void> {
    if (!edit || edit.nome.trim() === '' || ocupado.current) return
    if (edit.id === null) {
      ocupado.current = true
      let outro: Cliente | null | undefined
      try { outro = await chamar(window.api.clienteSemelhante(edit.nome, null)) } finally { ocupado.current = false }
      if (outro === undefined) return
      if (outro) { setExistente(outro); return }
    }
    await gravar(edit)
  }

  async function whatsapp(c: Cliente): Promise<void> {
    const url = linkWhatsapp(c.telefone, '')
    if (url === null) { avisar('atencao', 'Informe o WhatsApp do cliente com DDD'); return }
    await tentar(window.sistema.abrirWhatsapp(url))
  }
  async function duplicar(o: ItemListaOrcamento): Promise<void> {
    if (ocupado.current) return
    ocupado.current = true
    try { await duplicarEAbrir(chamar, o, onAbrir) } finally { ocupado.current = false }
  }

  return (
    <>
      {/* Topo próprio: o título leva a contagem, e o Topo de ui.tsx só aceita texto */}
      <div className="topo">
        <h1>Clientes {carregado && <span className="cli-cont">· {plural(lista.length, 'cadastrado', 'cadastrados')}</span>}</h1>
        <div className="acoes">
          <button type="button" className="btn prim" onClick={() => { setExistente(null); setEdit({ ...VAZIO }) }}><Plus /> Novo cliente</button>
        </div>
      </div>
      <div className="cli-grade">
        <section className="cartao cli-lista">
          <div className="cli-busca">
            <div className="busca-grande">
              <Search aria-hidden />
              <input type="search" autoFocus placeholder="Nome, telefone ou CPF/CNPJ" aria-label="Buscar cliente" title="Ctrl+F"
                value={busca} onChange={(e) => { setBusca(e.target.value); setSelecionado(null) }} />
            </div>
          </div>
          <table aria-label="Clientes">
            {porLetra(visiveis).map((g, gi) => (
              <tbody key={`${gi}-${g.letra}`}>
                <tr className="cli-letra"><th scope="rowgroup" colSpan={3}>{g.letra}</th></tr>
                {g.clientes.map((c) => (
                  <tr key={c.id} className={`clic${atual?.id === c.id ? ' sel' : ''}`} aria-selected={atual?.id === c.id} onClick={() => { setSelecionado(c.id); mostrarNoCelular('.cli-direita') }}>
                    <td className="cli-av"><Avatar nome={c.nome} indice={c.id ?? 0} /></td>
                    <td className="cli-nome"><span className="nome">{c.nome}</span>{c.telefone && <div className="sub">{c.telefone}</div>}</td>
                    <td className="n"><span className="cli-qtd" title={plural(c.orcamentos, 'orçamento', 'orçamentos')}>{c.orcamentos}</span></td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
          {carregando && <Carregando />}
          {carregado && visiveis.length === 0 && (
            lista.length === 0
              ? <Vazio icone={Users} titulo="Nenhum cliente ainda" texto="Os clientes entram aqui sozinhos quando você salva um orçamento." />
              : <NadaEncontrado termo={busca} onLimpar={() => setBusca('')} />
          )}
        </section>

        {atual && (
          <div className="cli-direita">
            <section className="cartao cli-perfil" data-testid="ficha">
              <div className="cli-l1">
                <Avatar nome={atual.nome} indice={atual.id ?? 0} tamanho={56} />
                <div className="cli-titulo">
                  <h2>{atual.nome}</h2>
                  {itens && itens.length > 0 && <div className="cli-desde">{desdeDe(itens)}</div>}
                </div>
                <div className="cli-acoes">
                  <button type="button" className="btn cli-zap" onClick={() => void whatsapp(atual)}><MessageCircle aria-hidden /> WhatsApp</button>
                  <button type="button" className="btn" onClick={() => { setExistente(null); setEdit(limpo(atual)) }}><Pencil aria-hidden /> Editar</button>
                  <button type="button" className="btn prim" onClick={() => onNovoOrcamento(limpo(atual))}><Plus aria-hidden /> Novo orçamento</button>
                </div>
              </div>
              {(atual.telefone || atual.documento || enderecoDe(atual)) && (
                <div className="cli-contatos">
                  {atual.telefone && <span className="cli-contato"><Phone aria-hidden /><span>WhatsApp</span>{atual.telefone}</span>}
                  {atual.documento && <span className="cli-contato"><IdCard aria-hidden /><span>{rotuloDocumento(atual.documento)}</span>{atual.documento}</span>}
                  {enderecoDe(atual) && <span className="cli-contato"><MapPin aria-hidden />{enderecoDe(atual)}</span>}
                </div>
              )}
              {numeros && (
                <div className="cli-kpis">
                  <div className="cli-kpi">
                    <span className="cli-lbl">Orçado</span><b>{formatarReais(numeros.orcado)}</b>
                    <small>em {plural(numeros.total, 'orçamento', 'orçamentos')}</small>
                  </div>
                  <div className="cli-kpi">
                    <span className="cli-lbl">Aprovado</span><b className="cli-verde">{formatarReais(numeros.aprovado)}</b>
                    {numeros.orcado > 0 && <small>{Math.round(numeros.aprovado / numeros.orcado * 100)}% do valor orçado</small>}
                  </div>
                  <div className="cli-kpi">
                    <span className="cli-lbl">Fechamento</span><b>{numeros.fechados} de {numeros.total}</b>
                    <Progresso pct={numeros.total > 0 ? numeros.fechados / numeros.total * 100 : 0} cor="var(--ok-ponto)" />
                  </div>
                  <div className="cli-kpi">
                    <span className="cli-lbl">Último pedido</span>
                    <b>{numeros.ultimoPedido ? haQuanto(diasEntre(numeros.ultimoPedido, hojeLocal())) : '—'}</b>
                    {numeros.ultimoPedido && <small>{formatarData(numeros.ultimoPedido)}</small>}
                  </div>
                </div>
              )}
            </section>
            <section className="cartao">
              <div className="cab2 cli-cab"><div><h3>Histórico</h3></div></div>
              {itens && itens.length > 0 && (
                <ul className="cli-hist">
                  {itens.map((o) => {
                    const canc = o.status === 'cancelado'
                    const data = formatarData(o.data)
                    return (
                      <li key={o.id} className={canc ? 'cli-canc' : undefined}>
                        <span className={`cli-ponto${CLASSE_ST[o.status]}`} aria-hidden />
                        <span className="cli-data"><b>{data.slice(0, 5)}</b>{data.slice(6)}</span>
                        <button type="button" className="cli-cartao" onClick={() => onAbrir(o.id)}>
                          <span className="cli-nn os-tag">{formatarOs(o.os)}</span>
                          <span className="cli-itens">{o.resumoItens}</span>
                        </button>
                        <span className={`cli-tot${canc ? ' cli-riscado' : ''}`}>{formatarReais(o.total)}</span>
                        <span><span className={`st${CLASSE_ST[o.status]}`}>{ROTULO_STATUS[o.status]}</span></span>
                        <button type="button" className="btn mini" onClick={() => void duplicar(o)}><Copy aria-hidden /> Duplicar</button>
                      </li>
                    )
                  })}
                </ul>
              )}
              {itens && itens.length === 0 && <div className="vazio">Este cliente ainda não tem orçamentos.</div>}
            </section>
          </div>
        )}
      </div>

      {edit && (
        <Dialogo
          titulo={edit.id === null ? 'Novo cliente' : 'Editar cliente'} onFechar={fechar} estreito
          rodape={existente ? (
            <>
              <span className="espaco" />
              <button type="button" className="btn" onClick={() => { const c = existente; fechar(); setBusca(''); setSelecionado(c.id) }}>Abrir cadastro existente</button>
              <button type="button" className="btn prim" onClick={() => void gravar(edit)}>Criar mesmo assim</button>
            </>
          ) : (
            <>
              <span className="espaco" />
              <button type="button" className="btn" onClick={fechar}>Cancelar</button>
              <button type="button" className="btn prim" disabled={!edit.nome.trim()} onClick={() => void salvar()}>Salvar</button>
            </>
          )}
        >
          {existente && (
            <div className="semelhante" role="note">
              <span>Já existe <b>{existente.nome}</b>{existente.telefone && ` — ${existente.telefone}`}. Abrir cadastro existente?</span>
            </div>
          )}
          <Campo rotulo="Nome" valor={edit.nome} autoFocus onChange={(v) => { setExistente(null); setEdit({ ...edit, nome: v }) }} />
          <div className="grade2">
            <Campo rotulo="WhatsApp" valor={edit.telefone} dica="(67) 99999-9999" onChange={(v) => setEdit({ ...edit, telefone: v })} />
            <Campo rotulo="CPF / CNPJ" valor={edit.documento} onChange={(v) => setEdit({ ...edit, documento: v })} />
          </div>
          <div className="grade2">
            <Campo rotulo="Rua" valor={edit.rua} onChange={(v) => setEdit({ ...edit, rua: v })} />
            <Campo rotulo="Número" valor={edit.numero} onChange={(v) => setEdit({ ...edit, numero: v })} />
          </div>
          <div className="grade2">
            <Campo rotulo="Bairro" valor={edit.bairro} onChange={(v) => setEdit({ ...edit, bairro: v })} />
            <Campo rotulo="Cidade" valor={edit.cidade} onChange={(v) => setEdit({ ...edit, cidade: v })} />
          </div>
        </Dialogo>
      )}
    </>
  )
}
