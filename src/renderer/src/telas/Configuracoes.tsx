import { useCallback, useEffect, useRef, useState } from 'react'
import { Building2, Check, CheckCheck, Database, FileText, FolderOpen, MessageSquare, Plus, RotateCcw, Smartphone, Sun, X } from 'lucide-react'
import type { InfoCelular } from '@shared/api'
import type { LucideIcon } from 'lucide-react'
import { arredondarPreco, formatarReais, lerNumero } from '@shared/dinheiro'
import { dataLocal, formatarData, hojeLocal, mensagemRetorno, mensagemWhatsapp } from '@shared/orcamento'
import type { ConfigOrcamento, ItemListaOrcamento, ItemOrcamento, Orcamento, Resumo } from '@shared/orcamento'
import type { SeedEmpresa } from '@shared/seed'
import logoPadrao from '../assets/logo-jr.png'
import { useAviso } from '../aviso'
import { CampoNumerico } from '../CampoNumerico'
import { CampoReais } from '../CampoReais'
import { PaginaCliente } from '../pdf/PaginaCliente'
import '../pdf/pdf.css'
import { escolherTema, temaEscolhido } from '../tema'
import type { Tema } from '../tema'
import { Confirmar, Topo } from '../ui'

type Aba = 'empresa' | 'orcamento' | 'mensagens' | 'aparencia' | 'banco' | 'celular'
/** [id, nome acessível, nome curto, descrição, ícone] */
const ABAS: [Aba, string, string, string, LucideIcon][] = [
  ['empresa', 'Empresa e PDF', 'Empresa', 'logo, dados e condições', Building2],
  ['orcamento', 'Orçamento', 'Orçamento', 'mínimo, validade, OS', FileText],
  ['mensagens', 'Mensagens', 'Mensagens', 'textos do WhatsApp', MessageSquare],
  ['aparencia', 'Aparência', 'Aparência', 'claro ou escuro', Sun],
  ['banco', 'Banco de dados e backup', 'Banco de dados', 'local e backup', Database],
  ['celular', 'Acesso pelo celular', 'Celular', 'Wi-Fi da loja e PIN', Smartphone],
]
/** No navegador do celular: banco, backup e o próprio acesso pelo celular são coisas do computador. */
const SO_NO_PC: Aba[] = ['banco', 'celular']
const TEMAS: [Tema, string, string][] = [['claro', 'Claro', 'fundo branco, como hoje'], ['escuro', 'Escuro', 'descansa a vista à noite'], ['sistema', 'Igual ao Windows', 'troca sozinho com o Windows']]
const MARCAS: [string, string][] = [['{cliente}', 'primeiro nome do cliente'], ['{os}', 'número da OS'], ['{total}', 'valor total do orçamento']]

interface Form {
  empresa: SeedEmpresa; condicoes: string[]
  minimo: number | null; passo: number | null; validade: number | null; formas: string; prazo: string; parado: number | null; proximaOs: number | null
  msgWhats: string; msgRetorno: string
}
/** Campos de cada aba: "Salvar" e "Descartar" valem só para a aba aberta. */
const CAMPOS: Record<Exclude<Aba, 'aparencia' | 'banco' | 'celular'>, (keyof Form)[]> = {
  empresa: ['empresa', 'condicoes'],
  orcamento: ['minimo', 'passo', 'validade', 'formas', 'prazo', 'parado', 'proximaOs'],
  mensagens: ['msgWhats', 'msgRetorno'],
}

interface InfoBanco { caminho: string; pastaBackup: string; backupAutomatico: boolean; revisarBackup?: boolean; ultimoBackup: string | null }
type Acao = 'trocar' | 'criar' | 'restaurar'

const linhas = (t: string): string[] => t.split('\n').map((l) => l.trim()).filter((l) => l !== '')
const inteiro = (t: string): number | null => { const n = lerNumero(t); return n !== null && Number.isInteger(n) && n >= 0 ? n : null }
const eq = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
/** Abas com campos do banco ("Salvar"/"Descartar"); as outras aplicam na hora. */
const temCampos = (a: Aba): a is keyof typeof CAMPOS => a in CAMPOS

function textoUltimoBackup(iso: string | null): string {
  if (iso === null) return 'nenhum ainda'
  const d = new Date(iso)
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const dia = dataLocal(iso)
  return `${dia === hojeLocal() ? 'hoje' : formatarData(dia)} às ${hora}`
}

/** Confere que o navegador consegue abrir a imagem (uma imagem quebrada travaria os PDFs). */
function decodifica(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(false)
    img.src = url
  })
}

// ---------- exemplos das prévias ----------
const item = (chave: string, quantidade: number, descricao: string, unitario: number): ItemOrcamento =>
  ({ chave, descricao, ocultarUnitario: false, entrada: { quantidade }, calculado: { unitario, total: unitario * quantidade } }) as unknown as ItemOrcamento
/** Orçamento fictício da prévia do PDF (só o que a página do cliente lê). */
const EXEMPLO: Orcamento = {
  id: null, os: 118, data: hojeLocal(), atendente: '', status: 'aguardando', versao: 0,
  cliente: { id: null, nome: 'Construtora Alicerce', documento: '', telefone: '(81) 99812-4410', rua: '', numero: '', bairro: '', cidade: '' },
  itens: [item('a', 1, 'Fachada ACM 600×150 cm', 420000), item('b', 8, 'Letra caixa iluminada 40 cm', 15500), item('c', 2, 'Placa PS 60×40 cm', 20000)],
  desconto: null, aplicarMinimo: true, entradaPct: 50, prazo: '15 dias úteis após aprovação', validadeDias: 15,
  pagamento: ['Pix', 'Dinheiro', 'Cartão de crédito'], observacoes: '', anexo: null,
}
const RESUMO: Resumo = { subtotal: 584000, desconto: 0, ajusteMinimo: 0, total: 584000, entrada: 292000, restante: 292000, minimoAplicado: false, lucro: 0, itensValidos: 3 }
const MSG_EXEMPLO: Orcamento = { ...EXEMPLO, cliente: { ...EXEMPLO.cliente, nome: 'Mariana' } }
const RETORNO_EXEMPLO: ItemListaOrcamento = {
  id: 0, os: 118, data: EXEMPLO.data, clienteId: null, clienteNome: 'Mariana', telefone: '', atendente: '', status: 'aguardando',
  total: RESUMO.total, resumoItens: '', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 15,
}

/** A página A4 do PDF do cliente, reduzida por igual nos dois eixos para caber na largura da caixa (nunca esticada). */
function PreviaPdf({ empresa, condicoes, logo }: { empresa: SeedEmpresa; condicoes: string[]; logo: string }): React.JSX.Element {
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = caixa.current as HTMLDivElement
    const medir = (): void => {
      const pag = el.querySelector<HTMLElement>('.pdf-pagina')
      if (pag && pag.offsetWidth > 0) pag.style.transform = `scale(${el.clientWidth / pag.offsetWidth})`
    }
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <aside className="cartao conf-lado">
      <span className="lbl">Prévia do PDF do cliente</span>
      <div ref={caixa} className="conf-a4" style={{ aspectRatio: '210 / 297' }} role="img" aria-label="Prévia do PDF do cliente">
        <PaginaCliente o={EXEMPLO} empresa={empresa} condicoes={condicoes} resumo={RESUMO} logoSrc={logo} />
      </div>
      <span className="dica">a página A4 de verdade, só que reduzida · atualiza enquanto você digita</span>
    </aside>
  )
}

/** Balão de WhatsApp com os marcadores trocados (e destacados) pelos valores do exemplo. */
function Balao({ modelo, trocar, hora }: { modelo: string; trocar: (marca: string) => string; hora: string }): React.JSX.Element {
  return (
    <div className="conf-balao">
      {modelo.split(/(\{(?:cliente|os|total)\})/).map((p, k) => (k % 2 === 1 ? <mark key={k}>{trocar(p)}</mark> : p))}
      <span className="conf-hora">{hora} <CheckCheck aria-hidden /></span>
    </div>
  )
}

function Texto({ rotulo, valor, onChange, classe }: { rotulo: string; valor: string; onChange: (v: string) => void; classe?: string }): React.JSX.Element {
  return (
    <div className={`campo${classe ? ` ${classe}` : ''}`}>
      <label>{rotulo}<input type="text" value={valor} onChange={(e) => onChange(e.target.value)} /></label>
    </div>
  )
}

/** Liga o acesso pelo celular neste computador, define o PIN e mostra o endereço para digitar no celular. */
function SecaoCelular(): React.JSX.Element {
  const { chamar, avisar } = useAviso()
  const [info, setInfo] = useState<InfoCelular | null>(null)
  const [pin, setPin] = useState('')
  useEffect(() => { void chamar(window.sistema.infoCelular()).then((i) => { if (i) setInfo(i) }) }, [chamar])
  async function definir(c: { ligado?: boolean; pin?: string }): Promise<boolean> {
    const i = await chamar(window.sistema.definirCelular(c))
    if (i) setInfo(i)
    return !!i
  }
  if (!info) return <section className="cartao" />
  return (
    <section className="cartao">
      <div className="conf-cab"><div><h3>Acesso pelo celular</h3><span className="dica">o celular abre o programa pelo Wi-Fi da loja · este computador precisa estar ligado com o programa aberto</span></div></div>
      <div className="conf-alt">
        <label className={`chave${info.ligado ? ' on' : ''}`}>
          <input type="checkbox" checked={info.ligado} disabled={!info.temPin} onChange={(e) => void definir({ ligado: e.target.checked })} />
          <i aria-hidden />
          <span>Permitir acesso pelo celular <b>neste computador</b></span>
        </label>
        <span className="dica">{info.temPin ? 'ligue só no PC do Josevaldo' : 'defina o PIN primeiro'}</span>
      </div>
      <form className="linha-acoes conf-pin" onSubmit={(e) => { e.preventDefault(); void definir({ pin }).then((ok) => { if (ok) { setPin(''); avisar('ok', info.temPin ? 'PIN trocado. Os celulares vão pedir o novo PIN.' : 'PIN salvo') } }) }}>
        <label className="campo">
          <span className="lbl">{info.temPin ? 'Trocar o PIN' : 'PIN (4 a 8 números)'}</span>
          <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/D/g, ''))} aria-label="PIN do celular" />
        </label>
        <button type="submit" className="btn" disabled={pin.length < 4}>Salvar PIN</button>
      </form>
      {info.erro && <p className="conf-erro" role="alert">Não foi possível ligar: {info.erro}</p>}
      {info.ligado && !info.erro && (
        info.enderecos.length > 0
          ? <div className="conf-celular">
              <span className="lbl">No celular, abra o navegador e digite</span>
              {info.enderecos.map((e) => <b key={e} className="conf-mono">{e}</b>)}
              <small>Depois do PIN, use "Adicionar à tela inicial" para ficar com o ícone do programa.</small>
            </div>
          : <p className="conf-erro" role="alert">Este computador não está em nenhuma rede.</p>
      )}
    </section>
  )
}

export default function Configuracoes({ onSujo }: { onSujo?: (sujo: boolean) => void }): React.JSX.Element {
  const { chamar, tentar, avisar } = useAviso()
  const [aba, setAba] = useState<Aba>('empresa')
  const [salvo, setSalvo] = useState<Form | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [cfgOrc, setCfgOrc] = useState<ConfigOrcamento | null>(null)
  const [logo, setLogo] = useState<string | null>(null)
  const [info, setInfo] = useState<InfoBanco | null>(null)
  const [falhou, setFalhou] = useState(false)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState<Acao | null>(null)
  const [tema, setTema] = useState<Tema>(temaEscolhido)
  const [novaForma, setNovaForma] = useState<string | null>(null)
  const ocupado = useRef(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const listaCondicoes = useRef<HTMLOListElement>(null)
  const focarCondicao = useRef(false)
  const txtWhats = useRef<HTMLTextAreaElement>(null)
  const txtRetorno = useRef<HTMLTextAreaElement>(null)

  const carregar = useCallback(async () => {
    setFalhou(false)
    const [emp, cond, cfg, orc, lg, bd] = await Promise.all([
      chamar(window.api.lerEmpresa()), chamar(window.api.lerCondicoes()), chamar(window.api.lerConfig()),
      chamar(window.api.lerConfigOrcamento()), chamar(window.api.lerLogo()), chamar(window.sistema.infoBanco()),
    ])
    if (emp === undefined || cond === undefined || cfg === undefined || orc === undefined || lg === undefined || bd === undefined) { setFalhou(true); return }
    const f: Form = {
      empresa: emp, condicoes: cond,
      minimo: cfg.valorMinimo, passo: cfg.passoArredondamento, validade: orc.validadeDias, formas: orc.formasPagamento.join('\n'),
      prazo: orc.modeloPrazo, parado: orc.diasParado, proximaOs: orc.proximaOs, msgWhats: orc.mensagemWhatsapp, msgRetorno: orc.mensagemRetorno,
    }
    setSalvo(f); setForm(f); setCfgOrc(orc); setLogo(lg); setInfo(bd)
  }, [chamar])
  useEffect(() => { void carregar() }, [carregar])

  // "Adicionar condição": a linha nova já chega com o cursor
  useEffect(() => {
    if (!focarCondicao.current) return
    focarCondicao.current = false
    listaCondicoes.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus()
  })

  const sujo = !!(salvo && form && (Object.keys(CAMPOS) as (keyof typeof CAMPOS)[]).some((a) => CAMPOS[a].some((k) => !eq(salvo[k], form[k]))))
  useEffect(() => {
    onSujo?.(sujo)
    try { window.sistema?.definirAlteracoes(sujo) } catch { /* sem canal: só a confirmação interna */ }
  }, [sujo, onSujo])
  useEffect(() => () => {
    onSujo?.(false)
    try { window.sistema?.definirAlteracoes(false) } catch { /* idem */ }
  }, [onSujo])

  if (falhou) {
    return (
      <>
        <Topo titulo="Configurações" />
        <div className="vazio" role="alert">
          <p>Não foi possível carregar as configurações.</p>
          <button type="button" className="btn" onClick={() => void carregar()}>Tentar de novo</button>
        </div>
      </>
    )
  }
  if (!form || !salvo || !cfgOrc || !info) return <Topo titulo="Configurações" />

  const mudar = <K extends keyof Form>(k: K, v: Form[K]): void => { setErro(''); setForm({ ...form, [k]: v }) }
  const abaSujo = temCampos(aba) && CAMPOS[aba].some((k) => !eq(salvo[k], form[k]))
  const formas = linhas(form.formas)

  function descartar(): void {
    if (!temCampos(aba) || !salvo || !form) return
    setErro('')
    setForm({ ...form, ...Object.fromEntries(CAMPOS[aba].map((k) => [k, salvo[k]])) })
  }

  async function salvar(): Promise<void> {
    if (!temCampos(aba) || !form || !salvo || ocupado.current) return
    ocupado.current = true
    try {
      setErro('')
      const f = form
      let gravado: Form = f
      if (aba === 'empresa') {
        const e = Object.fromEntries(Object.entries(f.empresa).map(([k, v]) => [k, v.trim()])) as unknown as SeedEmpresa
        const cond = linhas(f.condicoes.join('\n'))
        if (!(await tentar(window.api.salvarEmpresa(e)))) return
        if (!(await tentar(window.api.salvarCondicoes(cond)))) return
        gravado = { ...f, empresa: e, condicoes: cond }
      } else if (aba === 'orcamento') {
        if (f.minimo === null || f.passo === null || f.validade === null || f.parado === null) {
          setErro('Confira os números: há campos vazios ou inválidos.'); return
        }
        const formas = linhas(f.formas)
        // lê de novo: outro computador pode ter criado orçamentos desde que a tela abriu
        const atual = await chamar(window.api.lerConfigOrcamento())
        if (atual === undefined) return
        // a numeração só é validada/enviada se a pessoa mexeu no campo; senão vale a gravada (outro PC pode ter avançado)
        const mexeuOs = !eq(f.proximaOs, salvo.proximaOs)
        if (mexeuOs && f.proximaOs === null) { setErro('Confira os números: há campos vazios ou inválidos.'); return }
        if (mexeuOs && (f.proximaOs as number) < atual.proximaOs) { setErro(`O número da próxima OS só pode aumentar (atual: ${atual.proximaOs}).`); return }
        const proximaOs = mexeuOs ? (f.proximaOs as number) : atual.proximaOs
        if (!(await tentar(window.api.salvarConfig({ valorMinimo: f.minimo, passoArredondamento: f.passo })))) return
        const novo: ConfigOrcamento = { ...atual, validadeDias: f.validade, formasPagamento: formas, modeloPrazo: f.prazo, diasParado: f.parado, proximaOs }
        if (!(await tentar(window.api.salvarConfigOrcamento(novo)))) return
        setCfgOrc(novo)
        gravado = { ...f, formas: formas.join('\n'), proximaOs }
      } else {
        const atual = await chamar(window.api.lerConfigOrcamento())
        if (atual === undefined) return
        const novo: ConfigOrcamento = { ...atual, mensagemWhatsapp: f.msgWhats, mensagemRetorno: f.msgRetorno }
        if (!(await tentar(window.api.salvarConfigOrcamento(novo)))) return
        setCfgOrc(novo)
      }
      const campos = CAMPOS[aba]
      setSalvo((s) => (s ? { ...s, ...Object.fromEntries(campos.map((k) => [k, gravado[k]])) } : s))
      setForm((p) => (p ? { ...p, ...Object.fromEntries(campos.map((k) => [k, gravado[k]])) } : p))
      avisar('ok', 'Configurações salvas.')
    } finally { ocupado.current = false }
  }

  // ---------- listas editáveis ----------
  const adicionarCondicao = (): void => {
    focarCondicao.current = true
    mudar('condicoes', [...form.condicoes, ''])
  }
  function confirmarForma(): void {
    const v = (novaForma ?? '').trim()
    setNovaForma(null)
    if (v !== '' && !formas.includes(v)) mudar('formas', [...formas, v].join('\n'))
  }
  /** Põe o marcador onde está o cursor da mensagem e devolve o cursor logo depois dele. */
  function inserir(campo: 'msgWhats' | 'msgRetorno', el: HTMLTextAreaElement | null, marca: string): void {
    if (!el || !form) return
    const v = form[campo]
    const ini = el.selectionStart
    mudar(campo, v.slice(0, ini) + marca + v.slice(el.selectionEnd))
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ini + marca.length, ini + marca.length) })
  }

  // ---------- logo ----------
  function escolherLogo(e: React.ChangeEvent<HTMLInputElement>): void {
    const arq = e.target.files?.[0]
    e.target.value = ''
    if (!arq || ocupado.current) return
    ocupado.current = true
    const leitor = new FileReader()
    leitor.onerror = () => { ocupado.current = false; avisar('atencao', 'Não foi possível ler a imagem.') }
    leitor.onload = () => {
      void (async () => {
        try {
          const url = String(leitor.result)
          if (!(await decodifica(url))) { setErro('Não foi possível abrir essa imagem. Use um PNG ou JPG válido.'); return }
          if (await tentar(window.api.salvarLogo(url))) setLogo(url)
        } finally { ocupado.current = false }
      })()
    }
    leitor.readAsDataURL(arq)
  }
  async function voltarLogoPadrao(): Promise<void> {
    if (ocupado.current) return
    ocupado.current = true
    try { if (await tentar(window.api.salvarLogo(null))) setLogo(null) } finally { ocupado.current = false }
  }

  // ---------- banco e backup ----------
  async function recarregarInfo(): Promise<void> {
    const b = await chamar(window.sistema.infoBanco())
    if (b) setInfo(b)
  }
  async function executar(fn: () => Promise<void>): Promise<void> {
    if (ocupado.current) return
    ocupado.current = true
    try { await fn() } finally { ocupado.current = false }
  }
  const confirmada = (a: Acao): Promise<void> => executar(async () => {
    setConfirmar(null)
    // o programa reinicia se der certo; null/false = cancelou no diálogo
    if (a === 'trocar') await chamar(window.sistema.escolherBanco())
    else if (a === 'criar') await chamar(window.sistema.criarBanco())
    else await chamar(window.sistema.restaurarBackup())
  })
  const ligarAutomatico = (v: boolean): Promise<void> => executar(async () => {
    if (await tentar(window.sistema.definirBackup({ backupAutomatico: v }))) await recarregarInfo()
  })
  const escolherPasta = (): Promise<void> => executar(async () => {
    const pasta = await chamar(window.sistema.escolherPastaBackup())
    if (typeof pasta === 'string' && await tentar(window.sistema.definirBackup({ pastaBackup: pasta }))) await recarregarInfo()
  })
  const backupAgora = (): Promise<void> => executar(async () => {
    const caminho = await chamar(window.sistema.fazerBackupAgora())
    if (caminho === undefined) return
    avisar('ok', `Backup criado: ${caminho.split(/[\\/]/).pop()}`)
    await recarregarInfo()
  })
  const abrirPasta = (): Promise<void> => executar(async () => { await tentar(window.sistema.abrirPastaBackup()) })

  const TEXTO_CONFIRMA: Record<Acao, { titulo: string; texto: string; sim: string }> = {
    trocar: { titulo: 'Trocar o banco de dados?', texto: 'Este computador passa a usar o arquivo que você escolher. O programa vai reiniciar.', sim: 'Escolher o arquivo' },
    criar: { titulo: 'Criar banco novo?', texto: 'O banco novo leva o cadastro, a empresa e as configurações deste computador, começa sem orçamentos e sem clientes, na OS 001. O programa vai reiniciar.', sim: 'Escolher a pasta' },
    restaurar: { titulo: 'Restaurar um backup?', texto: 'Você vai escolher o arquivo de backup e confirmar. Os dados atuais serão substituídos pelos do backup. O programa vai reiniciar.', sim: 'Escolher o backup' },
  }

  const rodape = (
    <>
      {erro && <p className="conf-erro" role="alert">{erro}</p>}
      <div className="conf-rodape">
        {abaSujo && <span className="conf-sujo">Alterações não salvas</span>}
        <button type="button" className="btn" disabled={!abaSujo} onClick={descartar}>Descartar</button>
        <button type="button" className="btn prim" onClick={() => void salvar()}><Check aria-hidden /> Salvar configurações</button>
      </div>
    </>
  )
  const marcas = (campo: 'msgWhats' | 'msgRetorno', el: React.RefObject<HTMLTextAreaElement | null>, nome: string): React.JSX.Element => (
    <div className="conf-marcas larga">
      Inserir:
      {MARCAS.map(([m, desc]) => (
        <button key={m} type="button" title={desc} aria-label={`Inserir ${m} na ${nome}`} onClick={() => inserir(campo, el.current, m)}>{m}</button>
      ))}
    </div>
  )

  return (
    <>
      <Topo titulo="Configurações" />
      <div className="conf conf-grade">
        <nav className="cartao subnav" aria-label="Seções das configurações">
          {ABAS.filter(([id]) => !(window.sistema?.celular && SO_NO_PC.includes(id))).map(([id, nome, curto, desc, Icone]) => (
            <button key={id} type="button" className={id === aba ? 'ativo' : ''} aria-label={nome} aria-current={id === aba ? 'page' : undefined} onClick={() => { setErro(''); setAba(id) }}>
              <span className="conf-ic"><Icone aria-hidden /></span>
              <span><b>{curto}</b><small>{desc}</small></span>
            </button>
          ))}
        </nav>
        <div className="conf-col">
          {aba === 'empresa' && (
            <div className="conf-dois">
              <div className="conf-col">
                <section className="cartao">
                  <div className="conf-cab"><div><h3>Dados da empresa</h3><span className="dica">aparecem no topo dos PDFs</span></div></div>
                  <div className="logo-box">
                    <img src={logo ?? logoPadrao} alt="Logo da empresa" />
                    <div>
                      <div className="logo-acoes">
                        <button type="button" className="btn mini" onClick={() => arquivo.current?.click()}>Trocar logo</button>
                        {logo !== null && <button type="button" className="btn mini" onClick={() => void voltarLogoPadrao()}>Usar o logo padrão</button>}
                      </div>
                      <div className="sub">PNG ou JPG · fica guardado no banco</div>
                      <input ref={arquivo} type="file" accept="image/png,image/jpeg" hidden aria-label="Arquivo do logo" onChange={escolherLogo} />
                    </div>
                  </div>
                  <div className="form">
                    <Texto rotulo="Nome" valor={form.empresa.nome} onChange={(v) => mudar('empresa', { ...form.empresa, nome: v })} />
                    <Texto rotulo="CNPJ" valor={form.empresa.cnpj} onChange={(v) => mudar('empresa', { ...form.empresa, cnpj: v })} />
                    <Texto rotulo="WhatsApp" valor={form.empresa.whatsapp} onChange={(v) => mudar('empresa', { ...form.empresa, whatsapp: v })} />
                    <Texto rotulo="E-mail" valor={form.empresa.email} onChange={(v) => mudar('empresa', { ...form.empresa, email: v })} />
                    <Texto rotulo="Endereço" classe="larga" valor={form.empresa.endereco} onChange={(v) => mudar('empresa', { ...form.empresa, endereco: v })} />
                    <Texto rotulo="Chave PIX" valor={form.empresa.pix} onChange={(v) => mudar('empresa', { ...form.empresa, pix: v })} />
                    <Texto rotulo="Titular do PIX" valor={form.empresa.titularPix} onChange={(v) => mudar('empresa', { ...form.empresa, titularPix: v })} />
                  </div>
                </section>
                <section className="cartao">
                  <div className="conf-cab"><div><h3>Condições do orçamento</h3><span className="dica">saem numeradas no PDF do cliente</span></div></div>
                  <div className="conf-linhas">
                    <ol ref={listaCondicoes}>
                      {form.condicoes.map((t, k) => (
                        <li key={k}>
                          <span className="conf-nn" aria-hidden>{k + 1}</span>
                          <input type="text" aria-label={`Condição ${k + 1}`} value={t}
                            onChange={(e) => mudar('condicoes', form.condicoes.map((x, j) => (j === k ? e.target.value : x)))} />
                          <button type="button" className="conf-x" aria-label={`Remover condição ${k + 1}`}
                            onClick={() => mudar('condicoes', form.condicoes.filter((_, j) => j !== k))}><X aria-hidden /></button>
                        </li>
                      ))}
                    </ol>
                    <button type="button" className="conf-add" onClick={adicionarCondicao}><Plus aria-hidden /> Adicionar condição</button>
                  </div>
                </section>
                {rodape}
              </div>
              <PreviaPdf empresa={form.empresa} condicoes={linhas(form.condicoes.join('\n'))} logo={logo ?? logoPadrao} />
            </div>
          )}

          {aba === 'orcamento' && (
            <>
              <section className="cartao">
                <div className="conf-cab"><div><h3>Regras do orçamento</h3><span className="dica">valem para os orçamentos novos</span></div></div>
                <div className="form">
                  <div><CampoReais rotulo="Valor mínimo do pedido" valor={form.minimo} onChange={(v) => mudar('minimo', v)} /><div className="conf-ajuda">pedidos abaixo disso sobem para este valor</div></div>
                  <div>
                    <CampoReais rotulo="Passo de arredondamento" valor={form.passo} onChange={(v) => mudar('passo', v)} />
                    {form.passo !== null && form.passo > 0 && <div className="conf-ajuda">ex.: R$ 217,26 vira {formatarReais(arredondarPreco(21726, form.passo))}</div>}
                  </div>
                  <div><CampoNumerico rotulo="Validade padrão" sufixo="dias" valor={form.validade} onChange={(v) => mudar('validade', v)} ler={inteiro} formatar={String} /><div className="conf-ajuda">depois disso o orçamento aparece como vencido</div></div>
                  <div><CampoNumerico rotulo="Dias para um orçamento ficar parado" sufixo="dias" valor={form.parado} onChange={(v) => mudar('parado', v)} ler={inteiro} formatar={String} /><div className="conf-ajuda">sem resposta, vai para "Para chamar hoje" no Início</div></div>
                  <div className="conf-os"><CampoNumerico rotulo="Próxima OS" valor={form.proximaOs} onChange={(v) => mudar('proximaOs', v)} ler={inteiro} formatar={String} /><div className="conf-ajuda">só pode aumentar · atual: {cfgOrc.proximaOs}</div></div>
                  <div>
                    <Texto rotulo="Modelo de prazo" valor={form.prazo} onChange={(v) => mudar('prazo', v)} />
                    <div className="conf-ajuda"><code>{'{dias}'}</code> vira o maior prazo dos produtos → "{form.prazo.replace(/\{dias\}/g, '15')}"</div>
                  </div>
                  <div className="campo larga">
                    <span className="rot">Formas de pagamento</span>
                    <div className="filtros conf-formas">
                      {formas.map((f) => (
                        <span key={f} className="chip">{f}<button type="button" className="conf-x" aria-label={`Remover ${f}`} onClick={() => mudar('formas', formas.filter((x) => x !== f).join('\n'))}><X aria-hidden /></button></span>
                      ))}
                      {novaForma === null
                        ? <button type="button" className="chip conf-nova" onClick={() => setNovaForma('')}>+ Adicionar</button>
                        : <input type="text" className="conf-nova-forma" aria-label="Nova forma de pagamento" autoFocus value={novaForma}
                            onChange={(e) => setNovaForma(e.target.value)} onBlur={confirmarForma}
                            onKeyDown={(e) => { if (e.key === 'Enter') confirmarForma(); else if (e.key === 'Escape') setNovaForma(null) }} />}
                    </div>
                  </div>
                </div>
              </section>
              {rodape}
            </>
          )}

          {aba === 'mensagens' && (
            <div className="conf-dois">
              <div className="conf-col">
                <section className="cartao">
                  <div className="conf-cab"><div><h3>Mensagem ao enviar o orçamento</h3><span className="dica">usada no botão WhatsApp do orçamento</span></div></div>
                  <div className="form">
                    <div className="campo larga"><textarea ref={txtWhats} aria-label="Mensagem do WhatsApp" rows={4} value={form.msgWhats} onChange={(e) => mudar('msgWhats', e.target.value)} /></div>
                    {marcas('msgWhats', txtWhats, 'mensagem do WhatsApp')}
                  </div>
                </section>
                <section className="cartao">
                  <div className="conf-cab"><div><h3>Mensagem de retorno</h3><span className="dica">usada no botão Chamar dos orçamentos parados</span></div></div>
                  <div className="form">
                    <div className="campo larga"><textarea ref={txtRetorno} aria-label="Mensagem de retorno" rows={4} value={form.msgRetorno} onChange={(e) => mudar('msgRetorno', e.target.value)} /></div>
                    {marcas('msgRetorno', txtRetorno, 'mensagem de retorno')}
                  </div>
                </section>
                {rodape}
              </div>
              <aside className="cartao conf-lado" aria-label="Como o cliente recebe">
                <span className="lbl">Como o cliente recebe</span>
                <div className="conf-zap">
                  <Balao modelo={form.msgWhats} hora="14:32" trocar={(m) => mensagemWhatsapp(m, MSG_EXEMPLO, RESUMO.total)} />
                  <Balao modelo={form.msgRetorno} hora="09:10" trocar={(m) => mensagemRetorno(m, RETORNO_EXEMPLO)} />
                </div>
                <span className="dica">exemplo com um cliente fictício · as partes destacadas mudam em cada orçamento</span>
              </aside>
            </div>
          )}

          {aba === 'aparencia' && (
            <section className="cartao">
              <div className="conf-cab"><div><h3>Tema</h3><span className="dica">vale só para este computador · muda na hora</span></div></div>
              <div className="conf-temas" role="group" aria-label="Tema">
                {TEMAS.map(([id, nome, desc]) => (
                  <button key={id} type="button" className={`conf-tema${tema === id ? ' on' : ''}`} aria-pressed={tema === id} aria-label={nome} onClick={() => { escolherTema(id); setTema(id) }}>
                    <span className={`conf-mini ${id}`} aria-hidden>
                      {(id === 'sistema' ? ['claro', 'escuro'] : [id]).map((t) => (
                        <span key={t} className={`conf-mini-tela ${t}`}><span className="lat"><i /><i /><i /><i /></span><span className="cnt"><i className="l" /><i /><i /></span></span>
                      ))}
                    </span>
                    <span className="conf-tema-rot"><span className="r" />{nome}</span>
                    <small>{desc}</small>
                  </button>
                ))}
              </div>
              <p className="nota">Os PDFs continuam sempre claros, prontos para imprimir e mandar ao cliente.</p>
            </section>
          )}

          {aba === 'celular' && <SecaoCelular />}

          {aba === 'banco' && (
            <>
              <section className="cartao">
                <div className="conf-banco">
                  <span className="conf-grande"><Database aria-hidden /></span>
                  <div><h3>Conectado ao banco da loja</h3><span className="dica">os 3 computadores devem usar este mesmo arquivo, na pasta do computador do Josevaldo</span></div>
                  <span className="ok-pill">Conectado</span>
                </div>
                <input type="text" className="conf-caminho" readOnly aria-label="Arquivo usado por este computador" value={info.caminho} />
                <div className="linha-acoes conf-acoes">
                  <button type="button" className="btn" onClick={() => setConfirmar('trocar')}><FolderOpen aria-hidden /> Escolher arquivo existente</button>
                  <button type="button" className="btn" onClick={() => setConfirmar('criar')}><Plus aria-hidden /> Criar banco novo numa pasta</button>
                </div>
              </section>
              <section className="cartao">
                <div className="conf-cab"><div><h3>Backup</h3><span className="dica">cópias de segurança do banco</span></div></div>
                {info.revisarBackup && (
                  <p className="conf-erro conf-revisar" role="status">A configuração deste computador precisou ser refeita. Confira a pasta de backup e o backup automático abaixo e salve de novo.</p>
                )}
                <div className="conf-backup">
                  <div><span className="lbl">Último backup</span><b className={info.ultimoBackup ? 'ok' : ''}>{textoUltimoBackup(info.ultimoBackup)}</b></div>
                  <div><span className="lbl">Guardados</span><b>30 cópias</b></div>
                  <div><span className="lbl">Pasta</span><b className="conf-mono" title={info.pastaBackup}>{info.pastaBackup}</b></div>
                </div>
                <div className="conf-alt">
                  <label className={`chave${info.backupAutomatico ? ' on' : ''}`}>
                    <input type="checkbox" checked={info.backupAutomatico} onChange={(e) => void ligarAutomatico(e.target.checked)} />
                    <i aria-hidden />
                    <span>Fazer backup automático todo dia <b>neste computador</b> e guardar os últimos 30</span>
                  </label>
                  <span className="dica">ligue só no PC do Josevaldo</span>
                </div>
                <div className="linha-acoes">
                  <button type="button" className="btn prim" onClick={() => void backupAgora()}>Fazer backup agora</button>
                  <button type="button" className="btn" onClick={() => void abrirPasta()}>Abrir pasta de backup</button>
                  <button type="button" className="btn" onClick={() => void escolherPasta()}>Escolher pasta</button>
                </div>
                <div className="conf-perigo">
                  <RotateCcw aria-hidden />
                  <div><b>Restaurar um backup</b><small>substitui os dados atuais · feche o sistema nos outros computadores antes</small></div>
                  <button type="button" className="btn perigo" aria-label="Restaurar um backup" onClick={() => setConfirmar('restaurar')}>Restaurar</button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
      {confirmar && (
        <Confirmar
          titulo={TEXTO_CONFIRMA[confirmar].titulo}
          texto={TEXTO_CONFIRMA[confirmar].texto + (sujo ? ' As alterações não salvas desta tela serão perdidas.' : '')}
          rotuloSim={TEXTO_CONFIRMA[confirmar].sim} onNao={() => setConfirmar(null)} onSim={() => void confirmada(confirmar)}
        />
      )}
    </>
  )
}
