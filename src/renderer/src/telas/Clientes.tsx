import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { MessageCircle, Plus, Search } from 'lucide-react'
import { formatarNumero, formatarReais, normalizarBusca } from '@shared/dinheiro'
import { formatarData, formatarOs, linkWhatsapp, numerosCliente, ROTULO_STATUS } from '@shared/orcamento'
import type { Cliente, ItemListaOrcamento } from '@shared/orcamento'
import { useAviso } from '../aviso'
import { duplicarEAbrir } from '../duplicar'
import { Dialogo, Topo } from '../ui'
import { CLASSE_ST } from '../comum'
import type { OpcoesAbrir } from '../comum'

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
  const { chamar, tentar, informar } = useAviso()
  // só vira "carregado" se a carga deu certo: com falha o aviso já apareceu e não faz sentido dizer que não há clientes
  const [lista, setLista] = useState<ClienteLista[]>([])
  const [carregado, setCarregado] = useState(false)
  const recarregar = useCallback(async () => {
    const v = await chamar(window.api.listarClientes(''))
    if (v) { setLista(v); setCarregado(true) }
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
    if (url === null) { informar('Informe o WhatsApp do cliente com DDD'); return }
    await tentar(window.sistema.abrirWhatsapp(url))
  }
  async function duplicar(o: ItemListaOrcamento): Promise<void> {
    if (ocupado.current) return
    ocupado.current = true
    try { await duplicarEAbrir(chamar, o, onAbrir) } finally { ocupado.current = false }
  }

  return (
    <>
      <Topo titulo="Clientes">
        <button type="button" className="btn prim" onClick={() => { setExistente(null); setEdit({ ...VAZIO }) }}><Plus /> Novo cliente</button>
      </Topo>
      <div className="cli-grade">
        <section className="cartao cli-lista">
          <div className="cli-busca">
            <div className="busca-icone">
              <Search aria-hidden />
              <input type="search" autoFocus placeholder="Nome, telefone ou CPF/CNPJ" aria-label="Buscar cliente"
                value={busca} onChange={(e) => { setBusca(e.target.value); setSelecionado(null) }} />
            </div>
          </div>
          <table aria-label="Clientes">
            <thead><tr><th>Cliente</th><th className="n">Orçamentos</th></tr></thead>
            <tbody>
              {visiveis.map((c) => (
                <tr key={c.id} className={`clic${atual?.id === c.id ? ' sel' : ''}`} aria-selected={atual?.id === c.id} onClick={() => setSelecionado(c.id)}>
                  <td><span className="nome">{c.nome}</span>{c.telefone && <div className="sub">{c.telefone}</div>}</td>
                  <td className="n">{c.orcamentos}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {carregado && visiveis.length === 0 && (
            <div className="vazio">{lista.length === 0 ? 'Nenhum cliente ainda. Eles entram aqui ao salvar um orçamento.' : 'Nenhum cliente encontrado.'}</div>
          )}
        </section>

        {atual && (
          <div className="cli-direita">
            <section className="cartao" data-testid="ficha">
              <div className="cab2">
                <h3>{atual.nome}</h3>
                <div className="cli-acoes">
                  <button type="button" className="btn mini zap" onClick={() => void whatsapp(atual)}><MessageCircle /> WhatsApp</button>
                  <button type="button" className="btn mini" onClick={() => { setExistente(null); setEdit(limpo(atual)) }}>Editar</button>
                  <button type="button" className="btn mini prim" onClick={() => onNovoOrcamento(limpo(atual))}><Plus /> Novo orçamento</button>
                </div>
              </div>
              <div className="ficha">
                <div><div className="l">WhatsApp</div><div className="v">{atual.telefone || '—'}</div></div>
                <div><div className="l">CPF/CNPJ</div><div className="v">{atual.documento || '—'}</div></div>
                <div><div className="l">Endereço</div><div className="v">{enderecoDe(atual) || '—'}</div></div>
              </div>
              {numeros && (
                <div className="resumo-cli">
                  <span>Orçado <b>{formatarReais(numeros.orcado)}</b></span>
                  <span>Aprovado <b>{formatarReais(numeros.aprovado)}</b></span>
                  <span>Fechamento <b>{numeros.fechados} de {numeros.total}</b></span>
                  <span>Último pedido <b>{numeros.ultimoPedido ? formatarData(numeros.ultimoPedido) : '—'}</b></span>
                </div>
              )}
            </section>
            <section className="cartao">
              <div className="cab2"><h3>Histórico de orçamentos</h3><span className="dica">clique para abrir · Duplicar repete o pedido</span></div>
              {itens && itens.length > 0 && (
                <table>
                  <thead><tr><th>OS</th><th>Data</th><th>Itens</th><th className="n">Total</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {itens.map((o) => (
                      <tr key={o.id} className="clic" onClick={() => onAbrir(o.id)}>
                        <td>{formatarOs(o.os)}</td>
                        <td>{formatarData(o.data)}</td>
                        <td>{o.resumoItens}</td>
                        <td className="n">{formatarNumero(o.total / 100, 2)}</td>
                        <td><span className={`st${CLASSE_ST[o.status]}`}>{ROTULO_STATUS[o.status]}</span></td>
                        <td className="n"><button type="button" className="btn mini" onClick={(e) => { e.stopPropagation(); void duplicar(o) }}>Duplicar</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
