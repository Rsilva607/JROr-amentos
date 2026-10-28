import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Eye, EyeOff, FileText, MessageCircle, Paperclip, Pencil, Plus, Trash2 } from 'lucide-react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { entradaPadrao } from '@shared/motor/orcamento'
import {
  dataLocal, ehOs, estaVencido, formatarData, formatarOs, hojeLocal, linkWhatsapp, mensagemWhatsapp, orcamentoVazio, prazoPadrao, recalcular, resumir,
  ROTULO_STATUS, telefoneWhatsapp, validadeAte,
} from '@shared/orcamento'
import type {
  Cliente, ConfigOrcamento, Diferenca, ItemOrcamento, Orcamento as OrcamentoDados, StatusOrcamento,
} from '@shared/orcamento'
import { useAviso } from '../aviso'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { montarCadastro } from '../cadastro'
import { AdicionarProduto } from '../componentes/AdicionarProduto'
import { Dialogo } from '../ui'
import { atendenteLembrado, lembrarAtendente } from '../atendente'
import { useLista } from '../useLista'

interface Membro { id: number; nome: string; ativo: boolean }

function atendenteInicial(equipe: Membro[]): string {
  const ativos = equipe.filter((m) => m.ativo)
  const salvo = atendenteLembrado()
  if (salvo !== null && ativos.some((m) => m.nome === salvo)) return salvo
  return ativos[0]?.nome ?? ''
}

const numero = (n: number): string => formatarNumero(n, 3).replace(/,?0+$/, '')
const dinheiroCurto = (c: number): string => formatarNumero(c / 100, 2)
const nomeDoArquivo = (caminho: string): string => caminho.split(/[\\/]/).pop() ?? caminho

/** Linha pequena sob a descrição: o que entra no item (nomes, sem valores). */
function detalhe(i: ItemOrcamento): string {
  if (i.entrada.produtoId === null) return 'Item avulso'
  const nomes: string[] = []
  for (const l of i.calculado.linhas) if (l.rotulo && !nomes.includes(l.rotulo)) nomes.push(l.rotulo)
  const partes = nomes.slice(0, 3)
  if (i.entrada.instalacao > 0) partes.push('Instalação embutida no valor')
  if (partes.length === 0 && i.produtoNome) partes.push(i.produtoNome)
  return partes.join(' · ')
}

function Texto({ rotulo, valor, onChange, tipo = 'text', dica }: {
  rotulo: string; valor: string; onChange: (v: string) => void; tipo?: string; dica?: string
}): React.JSX.Element {
  const id = useId()
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} type={tipo} value={valor} placeholder={dica} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

/** Descrição editável no lugar: parece texto, vira campo ao focar; cresce com o conteúdo. */
function DescricaoEditavel({ valor, onChange }: { valor: string; onChange: (v: string) => void }): React.JSX.Element {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [valor])
  return (
    <textarea ref={ref} rows={1} className="desc-edit" aria-label="Descrição do item" value={valor}
      onChange={(e) => onChange(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
  )
}

const ETAPAS: { status: StatusOrcamento; rotulo: string }[] = [
  { status: 'aguardando', rotulo: 'Aguardando' }, { status: 'producao', rotulo: 'Em produção' }, { status: 'entregue', rotulo: 'Entregue' },
]

interface Props { id: number | null; onSujo?: (sujo: boolean) => void; /** Aberto por Duplicar de um orçamento vencido. */ copiaVencida?: boolean; /** Orçamento novo já com este cliente (vindo da ficha do cliente). */ clienteInicial?: Cliente }

export default function Orcamento({ id, onSujo, copiaVencida = false, clienteInicial }: Props): React.JSX.Element {
  const { chamar, tentar, informar } = useAviso()
  const { lista: produtos } = useLista<Produto>(() => window.api.listarProdutos())
  const [config, setConfig] = useState<Config | null>(null)
  const [cfg, setCfg] = useState<ConfigOrcamento | null>(null)
  const [equipe, setEquipe] = useState<Membro[]>([])
  const [o, setO] = useState<OrcamentoDados | null>(null)
  const [snap, setSnapEstado] = useState('')
  const snapRef = useRef('')
  const setSnap = useCallback((s: string): void => { snapRef.current = s; setSnapEstado(s) }, [])
  const oRef = useRef<OrcamentoDados | null>(null)
  oRef.current = o
  const mudandoStatus = useRef(false)
  const prazoEditado = useRef(false)
  const entradaEditada = useRef(false)
  const salvando = useRef<Promise<boolean> | null>(null)

  const [adicionar, setAdicionar] = useState(false)
  const [editar, setEditar] = useState<ItemOrcamento | null>(null)
  const [maisDados, setMaisDados] = useState(false)
  const [tipoDesc, setTipoDesc] = useState<'reais' | 'pct'>('reais')
  // aprovar: o recálculo foi pedido por "Recalcular e aprovar"; aprova depois de aplicar
  const [diferencas, setDiferencas] = useState<{ lista: Diferenca[]; itens: ItemOrcamento[]; valorMinimo: number | undefined; aprovar: boolean } | null>(null)
  const [pergunta, setPergunta] = useState<'vencido' | 'cancelar' | 'entregar' | null>(null)
  const [avisoCopia, setAvisoCopia] = useState(copiaVencida)
  const [entregueEm, setEntregueEm] = useState<string | null>(null)
  const [semelhante, setSemelhante] = useState<Cliente | null>(null)

  // cliente: busca com atraso
  const [termo, setTermo] = useState('')
  const [sugestoes, setSugestoes] = useState<Cliente[]>([])
  const [destaque, setDestaque] = useState(0)
  const nomeBase = useRef('')

  // ---------- carga ----------
  useEffect(() => {
    let vivo = true
    void (async () => {
      const [c, co, eq] = [await chamar(window.api.lerConfig()), await chamar(window.api.lerConfigOrcamento()), await chamar(window.api.listarEquipe())]
      if (!vivo || !c || !co || !eq) return
      setConfig(c); setCfg(co); setEquipe(eq)
      if (id === null) {
        const v = { ...orcamentoVazio(co, atendenteInicial(eq), hojeLocal()), valorMinimo: c.valorMinimo }
        if (clienteInicial) { v.cliente = { ...clienteInicial }; nomeBase.current = clienteInicial.nome }
        prazoEditado.current = false; entradaEditada.current = false
        setO(v); setSnap(JSON.stringify(v))
      } else {
        const l = await chamar(window.api.lerOrcamento(id))
        if (!vivo || !l) return
        prazoEditado.current = l.prazo.trim() !== ''; entradaEditada.current = true
        nomeBase.current = l.cliente.nome
        setTipoDesc(l.desconto?.tipo ?? 'reais')
        setO(l); setSnap(JSON.stringify(l))
        if (l.status === 'entregue' && l.entregueEm) setEntregueEm(l.entregueEm)
      }
    })()
    return () => { vivo = false }
  }, [id, chamar, setSnap])

  // ---------- alterações ----------
  const comDerivados = useCallback((novo: OrcamentoDados): OrcamentoDados => {
    let r = novo
    if (!prazoEditado.current && cfg) r = { ...r, prazo: prazoPadrao(r, produtos, cfg) }
    if (!entradaEditada.current) {
      const usados = r.itens.flatMap((i) => (i.entrada.produtoId === null ? [] : produtos.filter((p) => p.id === i.entrada.produtoId)))
      r = { ...r, entradaPct: entradaPadrao(usados) }
    }
    return r
  }, [cfg, produtos])

  const atualizar = useCallback((f: (p: OrcamentoDados) => OrcamentoDados): void => setO((p) => (p ? f(p) : p)), [])
  const mudarItens = useCallback((f: (itens: ItemOrcamento[]) => ItemOrcamento[]): void => {
    setO((p) => (p ? comDerivados({ ...p, itens: f(p.itens) }) : p))
  }, [comDerivados])

  function aoAdicionar(item: ItemOrcamento): void {
    mudarItens((is) => (is.some((i) => i.chave === item.chave) ? is.map((i) => (i.chave === item.chave ? item : i)) : [...is, item]))
  }
  function fecharJanela(): void { setAdicionar(false); setEditar(null) }

  const sujo = o !== null && JSON.stringify(o) !== snap
  useEffect(() => {
    onSujo?.(sujo)
    try { window.sistema?.definirAlteracoes(sujo) } catch { /* sem canal: só a confirmação interna */ }
  }, [sujo, onSujo])
  useEffect(() => () => {
    onSujo?.(false)
    try { window.sistema?.definirAlteracoes(false) } catch { /* idem */ }
  }, [onSujo])

  const resumo = useMemo(() => (o && config ? resumir(o, config) : null), [o, config])

  // ---------- cliente ----------
  useEffect(() => {
    if (termo.trim() === '') { setSugestoes([]); return }
    let vivo = true
    const t = setTimeout(() => {
      void (async () => {
        try {
          const r = await window.api.buscarClientes(termo)
          if (vivo && r.ok) { setSugestoes(r.valor.slice(0, 8)); setDestaque(0) }
        } catch { /* a busca é só uma ajuda: sem sugestões */ }
      })()
    }, 200)
    return () => { vivo = false; clearTimeout(t) }
  }, [termo])

  function digitarNome(v: string): void {
    atualizar((p) => ({ ...p, cliente: { ...p.cliente, nome: v, id: v !== nomeBase.current ? null : p.cliente.id } }))
    setTermo(v)
    setSemelhante(null)
  }
  function escolherCliente(c: Cliente): void {
    nomeBase.current = c.nome
    atualizar((p) => ({ ...p, cliente: { ...c } }))
    setTermo(''); setSugestoes([]); setSemelhante(null)
  }
  /** Ao sair do Nome sem ter escolhido da lista: avisa se já existe um cadastro com esse nome. */
  async function procurarSemelhante(): Promise<void> {
    setSugestoes([]); setTermo('')
    const c = oRef.current?.cliente
    if (!c || c.id !== null || c.nome.trim() === '') return
    try {
      const r = await window.api.clienteSemelhante(c.nome, c.id)
      if (r.ok && oRef.current?.cliente.nome === c.nome) setSemelhante(r.valor)
    } catch { /* a sugestão é só uma ajuda: segue como cliente novo */ }
  }
  function teclaNome(e: React.KeyboardEvent): void {
    if (sugestoes.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setDestaque((d) => Math.min(sugestoes.length - 1, d + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setDestaque((d) => Math.max(0, d - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); escolherCliente(sugestoes[destaque] ?? sugestoes[0]) }
    else if (e.key === 'Escape') { setSugestoes([]); setTermo('') }
  }
  const campoCliente = (k: keyof Cliente) => (v: string): void => atualizar((p) => ({ ...p, cliente: { ...p.cliente, [k]: v } }))

  // ---------- salvar ----------
  async function salvar(): Promise<boolean> {
    if (salvando.current) return salvando.current
    const p = (async (): Promise<boolean> => {
      const enviado = oRef.current
      if (!enviado) return false
      const v = await chamar(window.api.salvarOrcamento(enviado))
      if (!v) return false
      // o banco grava o cliente novo; o id dele volta junto para as próximas gravações não duplicarem
      const clienteId = v.clienteId
      const gravado = { ...enviado, id: v.id, os: v.os, versao: v.versao, cliente: { ...enviado.cliente, id: clienteId } }
      setSnap(JSON.stringify(gravado))
      const aplicar = (x: OrcamentoDados): OrcamentoDados => ({
        ...x, id: v.id, os: v.os, versao: v.versao,
        cliente: x.cliente.id === null && x.cliente.nome === enviado.cliente.nome ? { ...x.cliente, id: clienteId } : x.cliente,
      })
      if (oRef.current) oRef.current = aplicar(oRef.current)
      setO((x) => (x ? aplicar(x) : x))
      return true
    })()
    salvando.current = p
    try { return await p } finally { salvando.current = null }
  }
  const salvarRef = useRef(salvar)
  salvarRef.current = salvar

  /** Recusa o envio (PDF/WhatsApp) quando o orçamento não está pronto; devolve true se recusou. */
  function recusaEnvio(atual: OrcamentoDados): boolean {
    if (atual.itens.length === 0) { informar('Adicione pelo menos um item'); return true }
    if (atual.itens.some((i) => i.calculado.total === null)) { informar('Há itens sem preço — revise antes de enviar'); return true }
    return false
  }
  /** Novo ou com alterações: grava antes de gerar PDF/mensagem, para tudo sair com o total salvo. */
  async function salvarSeNecessario(atual: OrcamentoDados): Promise<boolean> {
    if (atual.id === null || JSON.stringify(atual) !== snap) return salvar()
    return true
  }

  async function gerarPdf(): Promise<void> {
    const atual = oRef.current
    if (!atual) return
    if (recusaEnvio(atual)) return
    if (!(await salvarSeNecessario(atual))) return
    const orcId = oRef.current?.id
    if (orcId === null || orcId === undefined) return
    const caminho = await chamar(window.sistema.salvarPdfCliente(orcId))
    if (caminho === undefined || caminho === null) return
    await registrarEnvio(orcId)
    informar('PDF salvo', { rotulo: 'Abrir PDF', aoClicar: () => { void chamar(window.sistema.abrirArquivo(caminho)) } })
  }

  /** PDF de uso interno (custos e lucro): só de orçamento salvo; grava antes se houver alterações. Não conta como envio. */
  async function gerarPdfInterno(): Promise<void> {
    const atual = oRef.current
    if (!atual) return
    if (recusaEnvio(atual)) return
    if (!(await salvarSeNecessario(atual))) return
    const orcId = oRef.current?.id
    if (orcId === null || orcId === undefined) return
    const caminho = await chamar(window.sistema.salvarPdfInterno(orcId))
    if (caminho === undefined || caminho === null) return
    informar('PDF interno salvo e aberto')
  }

  async function enviarWhatsapp(): Promise<void> {
    const atual = oRef.current
    if (!atual || !cfg || !config) return
    if (recusaEnvio(atual)) return
    if (telefoneWhatsapp(atual.cliente.telefone) === null) { informar('Informe o WhatsApp do cliente com DDD'); return }
    if (!(await salvarSeNecessario(atual))) return
    const final = oRef.current
    if (!final) return
    const url = linkWhatsapp(final.cliente.telefone, mensagemWhatsapp(cfg.mensagemWhatsapp, final, resumir(final, config).total))
    if (url === null) { informar('Informe o WhatsApp do cliente com DDD'); return }
    if (await tentar(window.sistema.abrirWhatsapp(url)) && final.id !== null) await registrarEnvio(final.id)
  }

  /** Marca o envio (zera o "parado" da Início). Falha aqui não atrapalha o envio, que já aconteceu. */
  async function registrarEnvio(orcId: number): Promise<void> {
    try { await window.api.registrarEnvio(orcId) } catch { /* só o aviso de parado fica sem atualizar */ }
  }

  // ---------- status ----------
  /** Muda o status só por mudarStatus (nunca salvando o status editado); salva antes se houver alterações. */
  async function mudarStatus(para: StatusOrcamento): Promise<void> {
    if (mudandoStatus.current) return
    mudandoStatus.current = true
    try {
      const atual = oRef.current
      if (!atual || atual.id === null) return
      if (JSON.stringify(atual) !== snapRef.current && !(await salvar())) return
      const gravado = oRef.current
      if (!gravado || gravado.id === null) return
      const r = await chamar(window.api.mudarStatus(gravado.id, para, gravado.versao))
      if (!r) return
      const aplicar = (x: OrcamentoDados): OrcamentoDados => ({ ...x, status: para, versao: r.versao })
      oRef.current = aplicar(gravado)
      setO((x) => (x ? aplicar(x) : x))
      setSnap(JSON.stringify(aplicar(JSON.parse(snapRef.current) as OrcamentoDados)))
      if (para === 'entregue') setEntregueEm(new Date().toISOString())
    } finally { mudandoStatus.current = false }
  }
  function aprovar(): void {
    const atual = oRef.current
    if (atual && estaVencido(atual, hojeLocal())) setPergunta('vencido')
    else void mudarStatus('producao')
  }

  async function pedirRecalculo(aprovando = false): Promise<void> {
    const atual = oRef.current
    if (!atual) return
    const [ms, as, ps, c] = [
      await chamar<Material[]>(window.api.listarMateriais()), await chamar<Acabamento[]>(window.api.listarAcabamentos()),
      await chamar<Produto[]>(window.api.listarProdutos()), await chamar(window.api.lerConfig()),
    ]
    if (!ms || !as || !ps || !c) return
    const r = recalcular(atual, montarCadastro(ms, as, ps, c))
    if (r.diferencas.length === 0) {
      informar('Nenhum preço mudou')
      if (aprovando) await mudarStatus('producao')
      return
    }
    setDiferencas({ lista: r.diferencas, itens: r.orcamento.itens, valorMinimo: r.orcamento.valorMinimo, aprovar: aprovando })
  }
  function aplicarRecalculo(): void {
    const p = oRef.current
    if (!diferencas || !p) return
    const { itens: novos, valorMinimo: minimo, aprovar: aprovando } = diferencas
    // oRef já recebe o novo valor: o mudarStatus logo abaixo precisa enxergar a alteração para salvar antes
    const novo = { ...comDerivados({ ...p, itens: p.itens.map((i) => novos.find((n) => n.chave === i.chave) ?? i) }), valorMinimo: minimo }
    oRef.current = novo
    setO(novo)
    setDiferencas(null)
    setAvisoCopia(false)
    if (aprovando) void mudarStatus('producao')
  }

  // ---------- atalhos ----------
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (document.querySelector('[role="dialog"]')) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void salvarRef.current() }
      else if (e.key === 'F2') { e.preventDefault(); setEditar(null); setAdicionar(true) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  async function escolherAnexo(): Promise<void> {
    const c = await chamar(window.sistema.escolherAnexo())
    if (c) atualizar((p) => ({ ...p, anexo: c }))
  }

  if (!o || !config || !cfg || !resumo) return <div className="placeholder"><div>Carregando…</div></div>

  const atendentes = equipe.filter((m) => m.ativo).map((m) => m.nome)
  if (o.atendente !== '' && !atendentes.includes(o.atendente)) atendentes.push(o.atendente)
  const formas = [...cfg.formasPagamento, ...o.pagamento.filter((f) => !cfg.formasPagamento.includes(f))]
  const qtdItens = o.itens.length

  return (
    <>
      <div className="topo orc-topo">
        <h1>{o.os === null ? 'Novo orçamento' : ehOs(o.status) ? 'Ordem de Serviço' : 'Orçamento'}</h1>
        <span className="os">{o.os === null ? 'Número na hora de salvar' : `nº ${formatarOs(o.os)}`}</span>
        <span className={`status st-${o.status}`}>{ROTULO_STATUS[o.status]}</span>
        <div className="acoes">
          {(sujo || o.id !== null) && <span className={`estado${sujo ? ' sujo' : ''}`}>{sujo ? 'Alterações não salvas' : 'Tudo salvo'}</span>}
          <button type="button" className="btn" onClick={() => void gerarPdf()}><FileText /> PDF do cliente</button>
          {o.id !== null && <button type="button" className="btn" onClick={() => void gerarPdfInterno()}><FileText /> PDF interno</button>}
          <button type="button" className="btn zap" onClick={() => void enviarWhatsapp()}><MessageCircle /> WhatsApp</button>
          <button type="button" className="btn prim" onClick={() => void salvar()}><Check /> Salvar <span className="kbd">Ctrl+S</span></button>
        </div>
      </div>

      {o.id !== null && (
        <section className="cartao barra-status">
          {o.status === 'cancelado'
            ? <span className="pilula-canc">Cancelado</span>
            : (
              <div className="etapas" aria-label="Etapas do pedido">
                {ETAPAS.map((e, n) => {
                  const atualN = ETAPAS.findIndex((x) => x.status === o.status)
                  return (
                    <Fragment key={e.status}>
                      {n > 0 && <span className="seta" aria-hidden>›</span>}
                      <span className={`e${n < atualN ? ' feito' : n === atualN ? ' atual' : ''}`}>{n + 1} · {e.rotulo}</span>
                    </Fragment>
                  )
                })}
              </div>
            )}
          <div className="acoes-status">
            {o.status === 'aguardando' && (
              <>
                <button type="button" className="btn" onClick={() => setPergunta('cancelar')}>Cancelar pedido</button>
                <button type="button" className="btn prim" onClick={aprovar}><Check /> Aprovado — iniciar produção</button>
              </>
            )}
            {o.status === 'producao' && (
              <>
                <button type="button" className="btn" onClick={() => void mudarStatus('aguardando')}>Voltar para aguardando</button>
                <button type="button" className="btn" onClick={() => setPergunta('cancelar')}>Cancelar pedido</button>
                <button type="button" className="btn prim" onClick={() => setPergunta('entregar')}><Check /> Entregue</button>
              </>
            )}
            {o.status === 'cancelado' && <button type="button" className="btn" onClick={() => void mudarStatus('aguardando')}>Reabrir</button>}
            {o.status === 'entregue' && entregueEm !== null && <span className="entregue-em">Entregue em {formatarData(dataLocal(entregueEm))}</span>}
          </div>
        </section>
      )}

      {o.id !== null && estaVencido(o, hojeLocal()) && (
        <div className="vencido" role="note">
          <AlertTriangle aria-hidden />
          <span>Este orçamento venceu em {formatarData(validadeAte(o))} ({o.validadeDias} dias depois de {formatarData(o.data)}). Os custos podem ter mudado desde então.</span>
          <button type="button" className="btn mini" onClick={() => void pedirRecalculo()}>Recalcular com custos atuais</button>
        </div>
      )}
      {avisoCopia && (
        <div className="vencido" role="note">
          <AlertTriangle aria-hidden />
          <span>Cópia de um orçamento vencido — confira os preços.</span>
          <button type="button" className="btn mini" onClick={() => void pedirRecalculo()}>Recalcular com custos atuais</button>
        </div>
      )}

      <div className="grade">
        <div className="coluna">
          <section className="cartao">
            <div className="cab">
              <span className="lbl">Cliente</span>
              <span className="lbl datas">{formatarData(o.data)} · válido até {formatarData(validadeAte(o))}</span>
            </div>
            <div className="cliente">
              <div className="campo nome-cli">
                <label htmlFor="orc-nome">Nome</label>
                <input id="orc-nome" type="text" autoComplete="off" role="combobox" aria-expanded={sugestoes.length > 0} aria-controls="orc-sugestoes"
                  aria-autocomplete="list" value={o.cliente.nome} onChange={(e) => digitarNome(e.target.value)} onKeyDown={teclaNome}
                  onBlur={() => void procurarSemelhante()} />
                {sugestoes.length > 0 && (
                  <ul id="orc-sugestoes" role="listbox" className="sugestoes">
                    {sugestoes.map((c, i) => (
                      <li key={`${c.id}-${i}`} role="option" aria-selected={i === destaque} className={i === destaque ? 'sel' : ''}
                        onMouseDown={(e) => { e.preventDefault(); escolherCliente(c) }}>
                        <b>{c.nome}</b>{c.telefone && <span>{c.telefone}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Texto rotulo="WhatsApp" valor={o.cliente.telefone} onChange={campoCliente('telefone')} dica="(67) 99999-9999" />
              <div className="campo">
                <label htmlFor="orc-atendente">Atendente</label>
                <select id="orc-atendente" value={o.atendente} onChange={(e) => { lembrarAtendente(e.target.value); atualizar((p) => ({ ...p, atendente: e.target.value })) }}>
                  {atendentes.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>
            {semelhante && (
              <div className="semelhante" role="note">
                <span>Já existe <b>{semelhante.nome}</b>{semelhante.telefone && ` — ${semelhante.telefone}`}.</span>
                <button type="button" className="link" onClick={() => escolherCliente(semelhante)}>Usar este cadastro</button>
                <button type="button" className="link" onClick={() => setSemelhante(null)}>Ignorar</button>
              </div>
            )}
            <div className="mais-dados">
              <button type="button" className="link" aria-expanded={maisDados} onClick={() => setMaisDados((v) => !v)}>
                {maisDados ? 'Menos dados' : 'Mais dados'}
              </button>
              {maisDados && (
                <div className="cliente2">
                  <Texto rotulo="CPF / CNPJ" valor={o.cliente.documento} onChange={campoCliente('documento')} />
                  <Texto rotulo="Rua" valor={o.cliente.rua} onChange={campoCliente('rua')} />
                  <Texto rotulo="Número" valor={o.cliente.numero} onChange={campoCliente('numero')} />
                  <Texto rotulo="Bairro" valor={o.cliente.bairro} onChange={campoCliente('bairro')} />
                  <Texto rotulo="Cidade" valor={o.cliente.cidade} onChange={campoCliente('cidade')} />
                </div>
              )}
            </div>
          </section>

          <section className="cartao">
            <table className="itens">
              <thead>
                <tr><th style={{ width: 56 }}>Qtd</th><th>Descrição</th><th className="n">Unit.</th><th className="n">Total</th><th style={{ width: 104 }} /></tr>
              </thead>
              <tbody>
                {o.itens.map((i) => (
                  <tr key={i.chave}>
                    <td>{i.entrada.quantidade !== null ? numero(i.entrada.quantidade) : i.entrada.loteQtd !== null ? numero(i.entrada.loteQtd) : ''}</td>
                    <td className="desc">
                      <div className="l1">
                        <DescricaoEditavel valor={i.descricao}
                          onChange={(v) => mudarItens((is) => is.map((x) => (x.chave === i.chave ? { ...x, descricao: v } : x)))} />
                        {i.entrada.instalacao > 0 && <span className="tag">com instalação</span>}
                      </div>
                      <div className="sub">{detalhe(i)}</div>
                    </td>
                    <td className={`n${i.ocultarUnitario ? ' oculto' : ''}`}>
                      {i.ocultarUnitario ? '•••••' : i.calculado.unitario !== null ? dinheiroCurto(i.calculado.unitario) : '—'}
                    </td>
                    <td className="n" data-testid="item-total">{i.calculado.total !== null ? dinheiroCurto(i.calculado.total) : '—'}</td>
                    <td className="acoes-linha">
                      <button type="button" className="icone" aria-label={i.ocultarUnitario ? 'Mostrar valor unitário' : 'Ocultar valor unitário'}
                        title={i.ocultarUnitario ? 'Mostrar valor unitário' : 'Ocultar valor unitário'}
                        onClick={() => mudarItens((is) => is.map((x) => (x.chave === i.chave ? { ...x, ocultarUnitario: !x.ocultarUnitario } : x)))}>
                        {i.ocultarUnitario ? <EyeOff /> : <Eye />}
                      </button>
                      <button type="button" className="icone" aria-label="Editar item" title="Editar item" onClick={() => { setEditar(i); setAdicionar(true) }}><Pencil /></button>
                      <button type="button" className="icone" aria-label="Remover item" title="Remover item"
                        onClick={() => mudarItens((is) => is.filter((x) => x.chave !== i.chave))}><Trash2 /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" className="add" onClick={() => { setEditar(null); setAdicionar(true) }}>
              <Plus /> Adicionar produto <span className="kbd">F2</span>
            </button>
          </section>

          <section className="cartao">
            <div className="cab"><span className="lbl">Condições</span></div>
            <div className="cond">
              <Texto rotulo="Prazo de entrega" valor={o.prazo}
                onChange={(v) => { prazoEditado.current = v.trim() !== ''; atualizar((p) => ({ ...p, prazo: v })) }} />
              <CampoMedida rotulo="Validade (dias)" valor={o.validadeDias}
                onChange={(v) => { if (v !== null && v >= 0) atualizar((p) => ({ ...p, validadeDias: Math.round(v) })) }} />
              <fieldset className="pagto">
                <legend>Forma de pagamento</legend>
                {formas.map((f) => (
                  <label key={f} className="chk">
                    <input type="checkbox" checked={o.pagamento.includes(f)}
                      onChange={(e) => atualizar((p) => ({ ...p, pagamento: e.target.checked ? [...p.pagamento, f] : p.pagamento.filter((x) => x !== f) }))} />
                    {f}
                  </label>
                ))}
              </fieldset>
              <div className="campo largo">
                <label htmlFor="orc-obs">Observações</label>
                <textarea id="orc-obs" rows={2} value={o.observacoes} onChange={(e) => atualizar((p) => ({ ...p, observacoes: e.target.value }))} />
              </div>
              <div className="anexo largo">
                {o.anexo === null
                  ? <button type="button" className="btn peq" onClick={() => void escolherAnexo()}><Paperclip /> Anexar arquivo</button>
                  : (
                    <>
                      <Paperclip aria-hidden /><span className="nome-anexo">{nomeDoArquivo(o.anexo)}</span>
                      <button type="button" className="btn peq" onClick={() => { const a = o.anexo; if (a) void chamar(window.sistema.abrirArquivo(a)) }}>Abrir anexo</button>
                      <button type="button" className="btn peq" onClick={() => atualizar((p) => ({ ...p, anexo: null }))}>Remover anexo</button>
                    </>
                  )}
              </div>
            </div>
          </section>
        </div>

        <aside className="cartao resumo">
          <div className="cab"><span className="lbl">Resumo</span></div>
          <div className="tot">
            <div className="linha"><span>Subtotal ({qtdItens} {qtdItens === 1 ? 'item' : 'itens'})</span><span data-testid="subtotal">{formatarReais(resumo.subtotal)}</span></div>
            <div className="linha desc-linha">
              <span>Desconto</span>
              <span className="desc-ctl">
                <select aria-label="Tipo de desconto" value={tipoDesc}
                  onChange={(e) => { setTipoDesc(e.target.value as 'reais' | 'pct'); atualizar((p) => ({ ...p, desconto: null })) }}>
                  <option value="reais">R$</option>
                  <option value="pct">%</option>
                </select>
                {tipoDesc === 'reais'
                  ? <CampoReais key="r" rotulo="Desconto" semRotuloVisivel valor={o.desconto?.valor ?? null} dica="—"
                    onChange={(v) => atualizar((p) => ({ ...p, desconto: v ? { tipo: 'reais', valor: v } : null }))} />
                  : <CampoMedida key="p" rotulo="Desconto" semRotuloVisivel valor={o.desconto?.valor ?? null} dica="—"
                    onChange={(v) => atualizar((p) => ({ ...p, desconto: v ? { tipo: 'pct', valor: v } : null }))} />}
              </span>
            </div>
            {resumo.minimoAplicado && (
              <div className="aviso" data-testid="aviso-minimo">
                Valor mínimo do pedido aplicado (+{formatarReais(resumo.ajusteMinimo)}).
                <label className="chk"><input type="checkbox" checked={o.aplicarMinimo} onChange={(e) => atualizar((p) => ({ ...p, aplicarMinimo: e.target.checked }))} /> Aplicar valor mínimo</label>
              </div>
            )}
            {!resumo.minimoAplicado && !o.aplicarMinimo && (
              <label className="chk"><input type="checkbox" checked={o.aplicarMinimo} onChange={(e) => atualizar((p) => ({ ...p, aplicarMinimo: e.target.checked }))} /> Aplicar valor mínimo</label>
            )}
            <div className="total"><span className="lbl">Total</span><b data-testid="total">{formatarReais(resumo.total)}</b></div>
            <div className="pag">
              <div className="ent"><span className="lbl">Entrada {numero(o.entradaPct)}%</span><b data-testid="entrada-valor">{formatarReais(resumo.entrada)}</b></div>
              <div><span className="lbl">Na retirada</span><b data-testid="restante-valor">{formatarReais(resumo.restante)}</b></div>
            </div>
            <div className="linha entrada-pct">
              <span>Entrada (%)</span>
              <CampoMedida rotulo="Entrada (%)" semRotuloVisivel valor={o.entradaPct}
                onChange={(v) => { if (v !== null && v >= 0) { entradaEditada.current = true; atualizar((p) => ({ ...p, entradaPct: Math.min(100, v) })) } }} />
            </div>
            <div className="linha lucro"><span>Lucro estimado</span><span data-testid="lucro">{formatarReais(resumo.lucro)}</span></div>
            <button type="button" className="link recalc" onClick={() => void pedirRecalculo()}>Recalcular com custos atuais</button>
          </div>
        </aside>
      </div>

      <AdicionarProduto aberto={adicionar} editar={editar} onAdicionar={aoAdicionar} onFechar={fecharJanela} />

      {pergunta === 'vencido' && (
        <Dialogo titulo="Orçamento vencido" estreito onFechar={() => setPergunta(null)}
          rodape={<>
            <button type="button" className="btn" onClick={() => setPergunta(null)}>Voltar</button>
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => { setPergunta(null); void mudarStatus('producao') }}>Aprovar como está</button>
            <button type="button" className="btn prim" onClick={() => { setPergunta(null); void pedirRecalculo(true) }}>Recalcular e aprovar</button>
          </>}>
          <p style={{ margin: 0 }}>Este orçamento já passou da validade e os custos podem ter mudado. Quer recalcular com os custos atuais antes de aprovar?</p>
        </Dialogo>
      )}
      {pergunta === 'entregar' && (
        <Dialogo titulo="Marcar como entregue?" estreito onFechar={() => setPergunta(null)}
          rodape={<>
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setPergunta(null)}>Voltar</button>
            <button type="button" className="btn prim" onClick={() => { setPergunta(null); void mudarStatus('entregue') }}>Confirmar entrega</button>
          </>}>
          <p style={{ margin: 0 }}>Depois de entregue, o pedido não pode mais voltar para produção.</p>
        </Dialogo>
      )}
      {pergunta === 'cancelar' && (
        <Dialogo titulo="Cancelar este pedido?" estreito onFechar={() => setPergunta(null)}
          rodape={<>
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setPergunta(null)}>Voltar</button>
            <button type="button" className="btn prim" onClick={() => { setPergunta(null); void mudarStatus('cancelado') }}>Cancelar pedido</button>
          </>}>
          <p style={{ margin: 0 }}>O orçamento continua guardado e pode ser reaberto depois.</p>
        </Dialogo>
      )}

      {diferencas && (
        <Dialogo titulo="Recalcular com custos atuais" onFechar={() => setDiferencas(null)}
          rodape={<>
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setDiferencas(null)}>Cancelar</button>
            <button type="button" className="btn prim" onClick={aplicarRecalculo}>Aplicar</button>
          </>}>
          <p style={{ margin: 0 }}>Com os custos de hoje, {diferencas.lista.length === 1 ? 'este item muda' : 'estes itens mudam'} de preço:</p>
          <table className="dif">
            <thead><tr><th>Item</th><th className="n">Antes</th><th className="n">Depois</th></tr></thead>
            <tbody>
              {diferencas.lista.map((d) => (
                <tr key={d.chave}>
                  <td>{d.descricao}</td>
                  <td className="n">{d.antes === null ? '—' : formatarReais(d.antes)}</td>
                  <td className="n">{d.depois === null ? <span>não foi possível recalcular</span> : <b>{formatarReais(d.depois)}</b>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Dialogo>
      )}
    </>
  )
}
