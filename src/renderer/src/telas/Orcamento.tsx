import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, CalendarDays, Check, ChevronDown, Eye, EyeOff, List, Paperclip, Pencil, Plus, Shirt, Tag, Trash2, User,
} from 'lucide-react'
import { temCamiseta, totalPecas } from '@shared/ficha'
import type { FichaCamisetas } from '@shared/ficha'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { entradaPadrao } from '@shared/motor/orcamento'
import {
  dataLocal, diasEntre, divisaoValor, ehOs, estaVencido, formatarData, formatarOs, hojeLocal, linkWhatsapp, mensagemWhatsapp, orcamentoVazio, prazoPadrao,
  recalcular, resumir, telefoneWhatsapp, validadeAte,
} from '@shared/orcamento'
import type {
  Cliente, ConfigOrcamento, Diferenca, ItemOrcamento, Orcamento as OrcamentoDados, StatusOrcamento,
} from '@shared/orcamento'
import { useAviso } from '../aviso'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { montarCadastro } from '../cadastro'
import { AdicionarProduto } from '../componentes/AdicionarProduto'
import { Avatar } from '../componentes/Visual'
import { BotaoEnvio, BotaoFogo, BotaoImpressao, BotaoPonto, TEMPO_QUEIMA, useAndamento } from '../componentes/Botoes'
import { useAnexo } from '../pdf/AnexoPdf'
import { Dialogo, ICONES } from '../ui'
import { atendenteLembrado, lembrarAtendente } from '../atendente'
import { useLista } from '../useLista'
import { Carregando } from '../componentes/Estados'
import { Numero, Rolante, semMovimento, usePilula } from '../movimento'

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

/** Salvar com etapas (só no clique e no Ctrl+S): cada etapa fica ao menos ETAPA_MS na tela; o verde "Salvo" fica SALVO_MS. */
const ETAPAS_SALVAR = ['Conferindo os itens', 'Calculando o total', 'Gravando no banco']
const ETAPA_MS = 350
const SALVO_MS = 1800
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
/** Abaixo disto (% do preço) o lucro fica vermelho. */
const LUCRO_BAIXO = 30

/** Ex.: "Ficha: 30 peças (2 modelos)". */
function textoFicha(f: FichaCamisetas): string {
  const n = totalPecas(f)
  const modelos = f.modelos.length > 1 ? ` (${f.modelos.length} modelos)` : ''
  return `Ficha: ${n} ${n === 1 ? 'peça' : 'peças'}${modelos}`
}

interface Props { id: number | null; onSujo?: (sujo: boolean) => void; /** Aberto por Duplicar de um orçamento vencido. */ copiaVencida?: boolean; /** Orçamento novo já com este cliente (vindo da ficha do cliente). */ clienteInicial?: Cliente }

export default function Orcamento({ id, onSujo, copiaVencida = false, clienteInicial }: Props): React.JSX.Element {
  const { chamar, tentar, informar, avisar } = useAviso()
  const { lista: produtos } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: categorias } = useLista<{ nome: string; icone: string }>(() => window.api.listarCategorias())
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
  const montado = useRef(true)
  useEffect(() => { montado.current = true; return () => { montado.current = false } }, [])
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
  const segDescRef = usePilula<HTMLSpanElement>()
  // botões que mostram o andamento; "Cancelar pedido" queima antes do status mudar
  const andZap = useAndamento(550)
  const andPdf = useAndamento()
  const andPdfInterno = useAndamento()
  const [queimando, setQueimando] = useState(false)
  // Salvar com etapas: q = 0 normal, 1 a 3 as etapas, 4 "Salvo"; antes = a que está saindo (sobe e some)
  const [salvarVis, setSalvarVis] = useState({ q: 0, antes: -1, total: 0 })
  const mostrandoEtapas = useRef(false)
  const [lucroAberto, setLucroAberto] = useState(false)
  // itens: o novo entra deslizando; o removido encolhe e some antes de sair da lista
  const [saindo, setSaindo] = useState<string[]>([])
  const vistos = useRef<Set<string> | null>(null)
  const novos = useRef(new Set<string>())
  if (o) {
    // na primeira carga nada "entra"; depois, toda chave que aparece é item novo
    if (vistos.current === null) vistos.current = new Set(o.itens.map((i) => i.chave))
    else for (const i of o.itens) if (!vistos.current.has(i.chave)) { vistos.current.add(i.chave); novos.current.add(i.chave) }
  }
  // etapas: a bola da etapa nova "estala" quando a linha termina de encher
  const iStatus = o ? ETAPAS.findIndex((x) => x.status === o.status) : -1
  const iAnterior = useRef(-1)
  const [chegou, setChegou] = useState<number | null>(null)
  useEffect(() => {
    const antes = iAnterior.current
    iAnterior.current = iStatus
    setChegou(null)
    if (antes < 0 || iStatus <= antes || semMovimento()) return
    const t = setTimeout(() => setChegou(iStatus), 380)
    return () => clearTimeout(t)
  }, [iStatus])

  // cliente: busca com atraso
  const [termo, setTermo] = useState('')
  const [sugestoes, setSugestoes] = useState<Cliente[]>([])
  const [destaque, setDestaque] = useState(0)
  const nomeBase = useRef('')

  // ---------- carga ----------
  const [erroCarga, setErroCarga] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  useEffect(() => {
    let vivo = true
    setErroCarga(false)
    void (async () => {
      const [c, co, eq] = [await chamar(window.api.lerConfig()), await chamar(window.api.lerConfigOrcamento()), await chamar(window.api.listarEquipe())]
      if (!vivo) return
      if (!c || !co || !eq) { setErroCarga(true); return }
      setConfig(c); setCfg(co); setEquipe(eq)
      if (id === null) {
        const v = { ...orcamentoVazio(co, atendenteInicial(eq), hojeLocal()), valorMinimo: c.valorMinimo }
        if (clienteInicial) { v.cliente = { ...clienteInicial }; nomeBase.current = clienteInicial.nome }
        prazoEditado.current = false; entradaEditada.current = false
        setO(v); setSnap(JSON.stringify(v))
      } else {
        const l = await chamar(window.api.lerOrcamento(id))
        if (!vivo) return
        if (!l) { setErroCarga(true); return }
        prazoEditado.current = l.prazo.trim() !== ''; entradaEditada.current = true
        nomeBase.current = l.cliente.nome
        setTipoDesc(l.desconto?.tipo ?? 'reais')
        setO(l); setSnap(JSON.stringify(l))
        if (l.status === 'entregue' && l.entregueEm) setEntregueEm(l.entregueEm)
        // aguardando que vence em até 2 dias (ou já venceu): lembra de chamar o cliente
        const dias = l.validadeDias - diasEntre(l.data, hojeLocal())
        if (l.status === 'aguardando' && dias <= 2) {
          avisar('atencao', dias < 0 ? 'Orçamento venceu' : dias === 0 ? 'Orçamento vence hoje' : `Orçamento vence em ${dias} ${dias === 1 ? 'dia' : 'dias'}`, {
            texto: `${dias < 0 ? 'Venceu em' : 'Válido até'} ${formatarData(validadeAte(l))}. Vale chamar o cliente no WhatsApp.`,
            acao: { rotulo: 'Chamar', aoClicar: () => { if (montado.current) zapRef.current() } },
          })
        }
      }
    })()
    return () => { vivo = false }
  }, [id, chamar, avisar, setSnap, tentativa])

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
  function removerItem(chave: string): void {
    const tirar = (): void => mudarItens((is) => is.filter((x) => x.chave !== chave))
    if (semMovimento()) { tirar(); return }
    setSaindo((s) => [...s, chave])
    setTimeout(() => { tirar(); setSaindo((s) => s.filter((c) => c !== chave)) }, 320)
  }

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
  const anexo = useAnexo(o?.anexo)

  // ---------- ficha de camisetas (preenchida no navegador) ----------
  const [ficha, setFicha] = useState<FichaCamisetas | null>(null)
  const idSalvo = o?.id ?? null
  useEffect(() => {
    if (idSalvo === null) { setFicha(null); return }
    let vivo = true
    const ler = async (): Promise<void> => {
      try {
        const r = await window.api.lerFicha(idSalvo)
        if (vivo && r.ok) setFicha(r.valor)
      } catch { /* é só um indicativo: sem a contagem */ }
    }
    void ler()
    window.addEventListener('focus', ler) // ao voltar do navegador, a contagem já vem atualizada
    return () => { vivo = false; window.removeEventListener('focus', ler) }
  }, [idSalvo])

  async function abrirFicha(): Promise<void> {
    const atual = oRef.current
    if (!atual || atual.id === null) return
    if (!(await salvarSeNecessario(atual))) return
    const id = oRef.current?.id
    if (id === null || id === undefined) return
    await chamar(window.sistema.abrirFicha(id))
  }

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
      const v = await chamar(window.api.salvarOrcamento(enviado), { tentarDeNovo: () => void salvarRef.current() })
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

  /**
   * Salvar do botão e do Ctrl+S: grava já e o botão mostra as etapas (cada uma ao menos ETAPA_MS para dar para ler; a última
   * espera o banco), depois o verde "Salvo R$ …" e volta. Erro: volta direto (o aviso de erro vem do salvar).
   * Clique de novo no meio: só grava, sem recomeçar as etapas. Os outros caminhos (status, PDF, WhatsApp) chamam salvar() direto.
   */
  async function salvarComEtapas(): Promise<void> {
    if (mostrandoEtapas.current) { void salvar(); return }
    const enviado = oRef.current
    if (!enviado || !config) return
    mostrandoEtapas.current = true
    const ir = (q: number, total = 0): void => { if (montado.current) setSalvarVis((v) => ({ q, antes: v.q, total })) }
    const fim = salvar()
    let ok: boolean | undefined
    void fim.then((v) => { ok = v })
    // erro corta a etapa na hora; deu certo, a etapa ainda fica o mínimo
    const etapa = (): Promise<unknown> => Promise.race([espera(ETAPA_MS), fim.then((v) => (v ? espera(ETAPA_MS) : undefined))])
    try {
      for (const q of [1, 2, 3]) {
        ir(q)
        await etapa()
        if (ok === false) break
      }
      if (await fim) {
        ir(4, resumir(enviado, config).total)
        await espera(SALVO_MS)
      }
    } finally {
      ir(0)
      mostrandoEtapas.current = false
    }
  }
  const salvarComEtapasRef = useRef(salvarComEtapas)
  salvarComEtapasRef.current = salvarComEtapas

  /** Recusa o envio (PDF/WhatsApp) quando o orçamento não está pronto; devolve true se recusou. */
  function recusaEnvio(atual: OrcamentoDados): boolean {
    if (atual.itens.length === 0) { avisar('atencao', 'Adicione pelo menos um item'); return true }
    if (atual.itens.some((i) => i.calculado.total === null)) { avisar('atencao', 'Há itens sem preço — revise antes de enviar'); return true }
    return false
  }
  /** Novo ou com alterações: grava antes de gerar PDF/mensagem, para tudo sair com o total salvo. */
  async function salvarSeNecessario(atual: OrcamentoDados): Promise<boolean> {
    if (atual.id === null || JSON.stringify(atual) !== snap) return salvar()
    return true
  }

  // um PDF por vez: atalho repetido ou clique duplo não abrem dois "Salvar como"
  const gerandoPdf = useRef(false)
  async function umPdfPorVez(gerar: () => Promise<void>): Promise<void> {
    if (gerandoPdf.current) return
    gerandoPdf.current = true
    try { await gerar() } finally { gerandoPdf.current = false }
  }

  /** Só anima o botão quando o orçamento pode sair (com itens e todos com preço); senão, só o aviso. */
  const comAndamento = (and: ReturnType<typeof useAndamento>, tarefa: () => Promise<boolean>) => async (): Promise<void> => {
    const atual = oRef.current
    if (!atual || recusaEnvio(atual)) return
    await and.rodar(tarefa)
  }
  const gerarPdf = (): Promise<void> => umPdfPorVez(comAndamento(andPdf, gerarPdfCliente))
  /** true quando o PDF foi salvo (Salvar como cancelado ou erro: false). */
  async function gerarPdfCliente(): Promise<boolean> {
    const atual = oRef.current
    if (!atual) return false
    if (!(await salvarSeNecessario(atual))) return false
    const orcId = oRef.current?.id
    if (orcId === null || orcId === undefined) return false
    const caminho = await chamar(window.sistema.salvarPdfCliente(orcId))
    if (caminho === undefined || caminho === null) return false
    await registrarEnvio(orcId)
    avisar('ok', 'PDF salvo', { acao: { rotulo: 'Abrir PDF', aoClicar: () => { void chamar(window.sistema.abrirArquivo(caminho)) } } })
    return true
  }

  /** PDF de uso interno (custos e lucro): só de orçamento salvo; grava antes se houver alterações. Não conta como envio. */
  const gerarPdfInterno = (): Promise<void> => umPdfPorVez(comAndamento(andPdfInterno, gerarPdfInternoJa))
  async function gerarPdfInternoJa(): Promise<boolean> {
    const atual = oRef.current
    if (!atual) return false
    if (!(await salvarSeNecessario(atual))) return false
    const orcId = oRef.current?.id
    if (orcId === null || orcId === undefined) return false
    const caminho = await chamar(window.sistema.salvarPdfInterno(orcId))
    if (caminho === undefined || caminho === null) return false
    avisar('ok', 'PDF interno salvo e aberto')
    return true
  }

  function enviarWhatsapp(): void {
    const atual = oRef.current
    if (!atual || !cfg || !config) return
    if (recusaEnvio(atual)) return
    if (telefoneWhatsapp(atual.cliente.telefone) === null) { avisar('atencao', 'Informe o WhatsApp do cliente com DDD'); return }
    void andZap.rodar(enviarWhatsappJa)
  }
  const zapRef = useRef(enviarWhatsapp)
  zapRef.current = enviarWhatsapp
  /** true quando a conversa abriu. */
  async function enviarWhatsappJa(): Promise<boolean> {
    const atual = oRef.current
    if (!atual || !cfg || !config) return false
    if (!(await salvarSeNecessario(atual))) return false
    const final = oRef.current
    if (!final) return false
    const url = linkWhatsapp(final.cliente.telefone, mensagemWhatsapp(cfg.mensagemWhatsapp, final, resumir(final, config).total))
    if (url === null) { avisar('atencao', 'Informe o WhatsApp do cliente com DDD'); return false }
    if (!(await tentar(window.sistema.abrirWhatsapp(url)))) return false
    if (final.id !== null) await registrarEnvio(final.id)
    return true
  }

  /** Marca o envio (zera o "parado" da Início). Falha aqui não atrapalha o envio, que já aconteceu. */
  async function registrarEnvio(orcId: number): Promise<void> {
    try { await window.api.registrarEnvio(orcId) } catch { /* só o aviso de parado fica sem atualizar */ }
  }

  // ---------- status ----------
  /**
   * Muda o status só por mudarStatus (nunca salvando o status editado); salva antes se houver alterações.
   * `espera`: a tela só mostra o status novo quando ela termina (a queima do "Cancelar pedido"); a trava vale até lá.
   */
  async function mudarStatus(para: StatusOrcamento, espera?: Promise<unknown>): Promise<void> {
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
      const aplicar = (campos: Partial<OrcamentoDados>): void => {
        const f = (x: OrcamentoDados): OrcamentoDados => ({ ...x, ...campos })
        oRef.current = f(oRef.current ?? gravado)
        setO((x) => (x ? f(x) : x))
        setSnap(JSON.stringify(f(JSON.parse(snapRef.current) as OrcamentoDados)))
      }
      // a versão nova vale já (um Ctrl+S durante a queima não dá conflito); o status aparece depois da espera
      aplicar({ versao: r.versao })
      if (espera) await espera
      if (!montado.current) return   // saiu da tela no meio: o banco já mudou, a tela não existe mais
      aplicar({ status: para })
      if (para === 'entregue') setEntregueEm(new Date().toISOString())
    } finally { mudandoStatus.current = false }
  }
  /**
   * Depois de confirmar: o pedido já vai para o banco (salvando antes, como os outros status) e o botão queima; a tela
   * só mostra "Cancelado" quando a queima termina (sem animação, na hora). Erro: a queima para e o aviso aparece.
   */
  async function cancelarPedido(): Promise<void> {
    if (mudandoStatus.current) return
    const queima = semMovimento() ? undefined : new Promise((r) => setTimeout(r, TEMPO_QUEIMA))
    if (queima) setQueimando(true)
    try { await mudarStatus('cancelado', queima) } finally { if (montado.current) setQueimando(false) }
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
  const pdfRef = useRef({ cliente: gerarPdf, interno: gerarPdfInterno, avisar })
  pdfRef.current = { cliente: gerarPdf, interno: gerarPdfInterno, avisar }
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if (document.querySelector('[role="dialog"]')) return
      const ctrl = e.ctrlKey || e.metaKey
      if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); void salvarComEtapasRef.current() }
      else if (ctrl && e.key.toLowerCase() === 'p') {
        e.preventDefault()   // sem o "imprimir" do Electron
        if (e.repeat) return
        // Ctrl+Shift+P = PDF interno, só de orçamento já salvo (igual ao botão, que só aparece depois de salvar)
        if (!e.shiftKey) void pdfRef.current.cliente()
        else if (oRef.current?.id != null) void pdfRef.current.interno()
        else pdfRef.current.avisar('atencao', 'Salve o orçamento para gerar o PDF interno')
      }
      else if (e.key === 'F2') { e.preventDefault(); setEditar(null); setAdicionar(true) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  async function escolherAnexo(): Promise<void> {
    const c = await chamar(window.sistema.escolherAnexo())
    if (c) atualizar((p) => ({ ...p, anexo: c }))
  }

  if (erroCarga) {
    return (
      <div className="erro-bloco" role="alert">
        <span className="ico" aria-hidden><AlertTriangle /></span>
        <div>
          <b>O orçamento não abriu</b>
          <p>Nada foi perdido, foi só a leitura que falhou. Tente de novo.</p>
          <button type="button" className="btn peq prim" onClick={() => setTentativa((n) => n + 1)}>Tentar de novo</button>
        </div>
      </div>
    )
  }
  if (!o || !config || !cfg || !resumo) return <section className="cartao orc-carregando"><Carregando linhas={5} /></section>

  const atendentes = equipe.filter((m) => m.ativo).map((m) => m.nome)
  if (o.atendente !== '' && !atendentes.includes(o.atendente)) atendentes.push(o.atendente)
  const formas = [...cfg.formasPagamento, ...o.pagamento.filter((f) => !cfg.formasPagamento.includes(f))]
  const qtdItens = o.itens.length
  const rotuloItens = `${qtdItens} ${qtdItens === 1 ? 'item' : 'itens'}`
  const iconeDoItem = (i: ItemOrcamento) => {
    const categoria = produtos.find((p) => p.id === i.entrada.produtoId)?.categoria
    return ICONES[categorias.find((c) => c.nome === categoria)?.icone ?? ''] ?? Tag
  }
  const divisao = divisaoValor(o, resumo)
  const lucroPct = resumo.total > 0 ? Math.round((resumo.lucro / resumo.total) * 100) : null
  const lucroBaixo = lucroPct !== null && lucroPct < LUCRO_BAIXO
  // detalhamento do lucro: o material sem o terceirizado, que aparece à parte; a mão de obra em R$ já está dentro do lucro
  const validos = o.itens.filter((i) => i.calculado.total !== null)
  const terceirizado = validos.reduce((s, i) => s + (i.calculado.terceirizado?.custo ?? 0), 0)
  const maoDeObraReais = validos.reduce((s, i) => s + (i.calculado.maoDeObraValor ?? 0), 0)
  const partesLucro = [
    { rotulo: 'Material', valor: divisao.material - terceirizado, cor: 'var(--c)' },
    ...(terceirizado > 0 ? [{ rotulo: 'Terceirizado', valor: terceirizado, cor: 'var(--m)' }] : []),
    { rotulo: 'Instalação e arte', valor: divisao.extras, cor: 'var(--y)' },
    ...(maoDeObraReais > 0 ? [{ rotulo: 'Mão de obra (no lucro)', valor: maoDeObraReais, cor: 'var(--lucro)' }] : []),
    { rotulo: 'Desconto dado', valor: resumo.desconto, cor: 'var(--texto3)' },
    { rotulo: 'Lucro', valor: resumo.lucro, cor: lucroBaixo ? 'var(--perigo)' : 'var(--lucro)' },
  ]
  const baseBarras = Math.max(resumo.subtotal, resumo.total)
  const rotulosSalvar = [
    <><Check /> Salvar <span className="kbd">Ctrl+S</span></>,
    ...ETAPAS_SALVAR.map((e) => <><i className="gira" />{e}</>),
    <><Check /> Salvo <span className="valor">{formatarReais(salvarVis.total)}</span></>,
  ]

  return (
    <>
      <div className="topo orc-topo">
        <h1>{o.os === null ? 'Novo orçamento' : ehOs(o.status) ? 'Ordem de Serviço' : 'Orçamento'}</h1>
        <span className="os">{o.os === null ? 'Número na hora de salvar' : `Nº ${formatarOs(o.os)}`}</span>
        <div className="acoes">
          {(sujo || o.id !== null) && (
            <span className={`estado${sujo ? ' sujo' : ' salvo'}`}>{sujo ? 'Alterações não salvas' : <><Check aria-hidden /> Tudo salvo</>}</span>
          )}
          <BotaoImpressao {...andPdf} rotulo="PDF do cliente" kbd="Ctrl+P" feito="PDF salvo" onClick={() => void gerarPdf()} />
          {o.id !== null && <BotaoImpressao {...andPdfInterno} rotulo="PDF interno" kbd="Ctrl+Shift+P" feito="PDF aberto" onClick={() => void gerarPdfInterno()} />}
          {ficha !== null && <span className="dica">{textoFicha(ficha)}</span>}
          {(ficha !== null || temCamiseta(o.itens)) && (
            <button type="button" className="btn" disabled={o.id === null} title={o.id === null ? 'Salve o orçamento primeiro' : 'Abre a ficha no navegador'}
              onClick={() => void abrirFicha()}><Shirt /> Ficha de camisetas</button>
          )}
          <BotaoEnvio {...andZap} onClick={enviarWhatsapp} />
          <BotaoPonto className={`salvar-etapas${salvarVis.q > 0 ? ' ocupado' : ''}${salvarVis.q === 4 ? ' feito' : ''}`}
            aria-label="Salvar" aria-keyshortcuts="Control+S" aria-busy={(salvarVis.q > 0 && salvarVis.q < 4) || undefined}
            onClick={() => void salvarComEtapas()}>
            <span className="etapas-salvar">
              {rotulosSalvar.map((r, i) => (
                <span key={i} className={`etapa${i === salvarVis.q ? ' vis' : i === salvarVis.antes ? ' saiu' : ''}`}>{r}</span>
              ))}
            </span>
          </BotaoPonto>
          <span className="so-leitor" aria-live="polite">
            {salvarVis.q === 0 ? '' : salvarVis.q === 4 ? `Salvo ${formatarReais(salvarVis.total)}` : ETAPAS_SALVAR[salvarVis.q - 1]}
          </span>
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
                  // entregue é a última etapa: já está feita, não "em andamento"
                  const feito = n < atualN || o.status === 'entregue'
                  return (
                    <Fragment key={e.status}>
                      {n > 0 && <span className={`traco${n <= atualN ? ' cheio' : ''}`} aria-hidden><i /></span>}
                      <span className={`e${feito ? ' feito' : n === atualN ? ' atual' : ''}${chegou === n ? ' chegou' : ''}`} aria-current={n === atualN ? 'step' : undefined}>
                        <span className="bola" aria-hidden>{feito ? <Check /> : n + 1}</span><span>{e.rotulo}</span>
                      </span>
                    </Fragment>
                  )
                })}
              </div>
            )}
          <div className="acoes-status">
            {o.status === 'aguardando' && (
              <>
                <BotaoFogo queimando={queimando} onClick={() => setPergunta('cancelar')}>Cancelar pedido</BotaoFogo>
                <button type="button" className="btn prim" disabled={queimando} onClick={aprovar}><Check /> Aprovado — iniciar produção</button>
              </>
            )}
            {o.status === 'producao' && (
              <>
                <button type="button" className="btn" disabled={queimando} onClick={() => void mudarStatus('aguardando')}>Voltar para aguardando</button>
                <BotaoFogo queimando={queimando} onClick={() => setPergunta('cancelar')}>Cancelar pedido</BotaoFogo>
                <BotaoPonto disabled={queimando} onClick={() => setPergunta('entregar')}><Check /> Entregue</BotaoPonto>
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

      <div className="grade chega">
        <div className="coluna">
          <section className="cartao">
            <div className="orc-secao-cab">
              <span className="ico"><User aria-hidden /></span><h3>Cliente</h3>
              <span className="dir">criado em {formatarData(o.data)} · válido até {formatarData(validadeAte(o))}</span>
            </div>
            <div className="cliente">
              <div className={`campo nome-cli${o.cliente.nome.trim() ? ' com-avatar' : ''}`}>
                <label htmlFor="orc-nome">Nome</label>
                {o.cliente.nome.trim() && <Avatar nome={o.cliente.nome} indice={0} tamanho={28} />}
                <textarea id="orc-nome" rows={1} spellCheck={false} autoComplete="off" role="combobox" aria-expanded={sugestoes.length > 0} aria-controls="orc-sugestoes"
                  aria-autocomplete="list" value={o.cliente.nome} onChange={(e) => digitarNome(e.target.value.replace(/[\r\n]+/g, ' '))}
                  onKeyDown={(e) => { teclaNome(e); if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.preventDefault() }}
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
                {maisDados ? '− CPF/CNPJ e endereço' : '+ CPF/CNPJ e endereço'}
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
            <div className="orc-secao-cab">
              <span className="ico"><List aria-hidden /></span><h3>Itens</h3>
              {qtdItens > 0 && <span className="dir">{rotuloItens} · {formatarReais(resumo.subtotal)}</span>}
            </div>
            <table className="itens" aria-label="Itens do orçamento">
              <tbody>
                {o.itens.map((i) => {
                  const Ic = iconeDoItem(i)
                  const qtd = i.entrada.quantidade !== null ? numero(i.entrada.quantidade) : i.entrada.loteQtd !== null ? numero(i.entrada.loteQtd) : ''
                  return (
                  <tr key={i.chave} className={saindo.includes(i.chave) ? 'sai' : novos.current.has(i.chave) ? 'entra' : undefined}>
                    <td className="ic"><span className="ic-cel"><Ic aria-hidden /></span></td>
                    <td className="qtd">{qtd !== '' && <span className="orc-qtd">{qtd}×</span>}</td>
                    <td className="desc">
                      <div className="l1">
                        <DescricaoEditavel valor={i.descricao}
                          onChange={(v) => mudarItens((is) => is.map((x) => (x.chave === i.chave ? { ...x, descricao: v } : x)))} />
                        {i.entrada.instalacao > 0 && <span className="tag">com instalação</span>}
                      </div>
                      <div className="sub">{detalhe(i)}</div>
                    </td>
                    <td className={`n uni${i.ocultarUnitario ? ' oculto' : ''}`}>
                      {i.ocultarUnitario ? '•••••' : i.calculado.unitario !== null ? `${dinheiroCurto(i.calculado.unitario)} / un` : '—'}
                    </td>
                    <td className="n orc-item-tot" data-testid="item-total">{i.calculado.total !== null ? dinheiroCurto(i.calculado.total) : '—'}</td>
                    <td className="acoes-linha">
                      <button type="button" className="icone" aria-label={i.ocultarUnitario ? 'Mostrar valor unitário' : 'Ocultar valor unitário'}
                        title={i.ocultarUnitario ? 'Mostrar valor unitário' : 'Ocultar valor unitário'}
                        onClick={() => mudarItens((is) => is.map((x) => (x.chave === i.chave ? { ...x, ocultarUnitario: !x.ocultarUnitario } : x)))}>
                        {i.ocultarUnitario ? <EyeOff /> : <Eye />}
                      </button>
                      <button type="button" className="icone" aria-label="Editar item" title="Editar item" onClick={() => { setEditar(i); setAdicionar(true) }}><Pencil /></button>
                      <button type="button" className="icone" aria-label="Remover item" title="Remover item"
                        disabled={saindo.includes(i.chave)} onClick={() => removerItem(i.chave)}><Trash2 /></button>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
            <button type="button" className="add" onClick={() => { setEditar(null); setAdicionar(true) }}>
              <Plus /> Adicionar produto <span className="kbd">F2</span>
            </button>
          </section>

          <section className="cartao">
            <div className="orc-secao-cab"><span className="ico"><CalendarDays aria-hidden /></span><h3>Condições</h3></div>
            <div className="cond">
              <Texto rotulo="Prazo de entrega" valor={o.prazo}
                onChange={(v) => { prazoEditado.current = v.trim() !== ''; atualizar((p) => ({ ...p, prazo: v })) }} />
              <CampoMedida rotulo="Validade (dias)" valor={o.validadeDias}
                onChange={(v) => { if (v !== null && v >= 0) atualizar((p) => ({ ...p, validadeDias: Math.round(v) })) }} />
              <fieldset className="pagto">
                <legend>Forma de pagamento</legend>
                {formas.map((f) => {
                  const marcado = o.pagamento.includes(f)
                  return (
                    <button key={f} type="button" className={`chip${marcado ? ' on' : ''}`} aria-pressed={marcado}
                      onClick={() => atualizar((p) => ({ ...p, pagamento: p.pagamento.includes(f) ? p.pagamento.filter((x) => x !== f) : [...p.pagamento, f] }))}>
                      {marcado && <Check aria-hidden />}{f}
                    </button>
                  )
                })}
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
                      {anexo.src ? <img className="orc-mini" src={anexo.src} alt="" onError={anexo.aoErro} /> : <Paperclip aria-hidden />}
                      <span className="nome-anexo">
                        <b>{nomeDoArquivo(o.anexo)}</b>
                        {anexo.src && <small>vai junto no PDF como “Arte / referência”</small>}
                      </span>
                      <button type="button" className="btn peq" onClick={() => { const a = o.anexo; if (a) void chamar(window.sistema.abrirArquivo(a)) }}>Abrir anexo</button>
                      <button type="button" className="btn peq" onClick={() => atualizar((p) => ({ ...p, anexo: null }))}>Remover anexo</button>
                    </>
                  )}
              </div>
              <label className="chk largo">
                {/* desmarcado vira undefined (como no banco), para não acusar alteração à toa */}
                <input type="checkbox" checked={o.marcaDagua === true} onChange={(e) => atualizar((p) => ({ ...p, marcaDagua: e.target.checked || undefined }))} />
                Marca d’água “Confidencial” no PDF do cliente
              </label>
            </div>
          </section>
        </div>

        <aside className="cartao resumo">
          <div className="orc-secao-cab"><h3>Resumo</h3></div>
          <div className="tot">
            <div className="linha"><span>Subtotal ({rotuloItens})</span><span data-testid="subtotal"><Numero valor={resumo.subtotal} formatar={formatarReais} /></span></div>
            <div className="linha desc-linha">
              <span>Desconto</span>
              <span className="desc-ctl">
                <span ref={segDescRef} className="seg" role="group" aria-label="Tipo de desconto">
                  {(['reais', 'pct'] as const).map((t) => (
                    <button key={t} type="button" aria-pressed={tipoDesc === t}
                      onClick={() => { if (t !== tipoDesc) { setTipoDesc(t); atualizar((p) => ({ ...p, desconto: null })) } }}>
                      {t === 'reais' ? 'R$' : '%'}
                    </button>
                  ))}
                </span>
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
            <div className="total">
              <span className="lbl">Total</span><b data-testid="total"><Rolante texto={formatarReais(resumo.total)} /></b>
              <small>{rotuloItens} · válido até {formatarData(validadeAte(o)).slice(0, 5)}</small>
            </div>
            <div className="pag">
              <div>
                <span className="lbl">Entrada</span><b data-testid="entrada-valor"><Numero valor={resumo.entrada} formatar={formatarReais} /></b>
                <span className="entrada-pct">
                  <CampoMedida rotulo="Entrada (%)" semRotuloVisivel valor={o.entradaPct}
                    onChange={(v) => { if (v !== null && v >= 0) { entradaEditada.current = true; atualizar((p) => ({ ...p, entradaPct: Math.min(100, v) })) } }} /> %
                </span>
              </div>
              <div><span className="lbl">Na retirada</span><b data-testid="restante-valor"><Numero valor={resumo.restante} formatar={formatarReais} /></b><small>restante</small></div>
            </div>
            <div className={`orc-lucro${lucroBaixo ? ' baixo' : ''}${lucroAberto ? ' aberto' : ''}`}>
              <button type="button" aria-expanded={lucroAberto} aria-controls="orc-lucro-corpo" onClick={() => setLucroAberto((v) => !v)}>
                <span className="anel" aria-hidden>
                  <svg viewBox="0 0 50 50">
                    <circle className="trilho" cx="25" cy="25" r="21" />
                    <circle className="cheio" cx="25" cy="25" r="21" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - Math.max(0, Math.min(100, lucroPct ?? 0))} />
                  </svg>
                  <b>{lucroPct === null ? '—' : `${lucroPct}%`}</b>
                </span>
                <span className="txt">
                  Lucro estimado
                  <strong data-testid="lucro"><Numero valor={resumo.lucro} formatar={formatarReais} /></strong>
                  {lucroPct !== null && <span className="so-leitor">{lucroPct}% do preço</span>}
                </span>
                <ChevronDown className="seta" aria-hidden />
              </button>
              {lucroBaixo && <small className="alerta">Lucro baixo: menos de {LUCRO_BAIXO}% do preço. Confira o desconto.</small>}
              <div className="corpo" id="orc-lucro-corpo" aria-hidden={!lucroAberto}>
                <div>
                  <ul>
                    {partesLucro.map((p) => (
                      <li key={p.rotulo}>
                        <div className="r"><span>{p.rotulo}</span><b>{formatarReais(p.valor)}</b></div>
                        <div className="barra"><i style={{ width: `${baseBarras > 0 ? Math.min(100, Math.max(0, (p.valor / baseBarras) * 100)) : 0}%`, background: p.cor }} /></div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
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
            <button type="button" className="btn prim" onClick={() => { setPergunta(null); void cancelarPedido() }}>Cancelar pedido</button>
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
