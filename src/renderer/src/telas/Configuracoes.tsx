import { useCallback, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { lerNumero } from '@shared/dinheiro'
import { dataLocal, formatarData, hojeLocal } from '@shared/orcamento'
import type { ConfigOrcamento } from '@shared/orcamento'
import type { SeedEmpresa } from '@shared/seed'
import logoPadrao from '../assets/logo-jr.png'
import { useAviso } from '../aviso'
import { CampoNumerico } from '../CampoNumerico'
import { CampoReais } from '../CampoReais'
import { escolherTema, temaEscolhido } from '../tema'
import type { Tema } from '../tema'
import { Confirmar, Topo } from '../ui'

type Aba = 'empresa' | 'orcamento' | 'mensagens' | 'aparencia' | 'banco'
const ABAS: [Aba, string][] = [['empresa', 'Empresa e PDF'], ['orcamento', 'Orçamento'], ['mensagens', 'Mensagens'], ['aparencia', 'Aparência'], ['banco', 'Banco de dados e backup']]
const TEMAS: [Tema, string][] = [['claro', 'Claro'], ['escuro', 'Escuro'], ['sistema', 'Igual ao Windows']]

interface Form {
  empresa: SeedEmpresa; condicoes: string
  minimo: number | null; passo: number | null; validade: number | null; formas: string; prazo: string; parado: number | null; proximaOs: number | null
  msgWhats: string; msgRetorno: string
}
/** Campos de cada aba: "Salvar" e "Descartar" valem só para a aba aberta. */
const CAMPOS: Record<Exclude<Aba, 'aparencia' | 'banco'>, (keyof Form)[]> = {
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
  if (iso === null) return 'nenhum backup ainda'
  const d = new Date(iso)
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const dia = dataLocal(iso)
  return `último backup: ${dia === hojeLocal() ? 'hoje' : formatarData(dia)}, ${hora}`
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

function Texto({ rotulo, valor, onChange, classe }: { rotulo: string; valor: string; onChange: (v: string) => void; classe?: string }): React.JSX.Element {
  return (
    <div className={`campo${classe ? ` ${classe}` : ''}`}>
      <label>{rotulo}<input type="text" value={valor} onChange={(e) => onChange(e.target.value)} /></label>
    </div>
  )
}
function Area({ rotulo, valor, onChange, linhasVisiveis, semRotulo }: { rotulo: string; valor: string; onChange: (v: string) => void; linhasVisiveis: number; semRotulo?: boolean }): React.JSX.Element {
  return (
    <div className="campo larga">
      <label>{!semRotulo && rotulo}<textarea aria-label={semRotulo ? rotulo : undefined} rows={linhasVisiveis} value={valor} onChange={(e) => onChange(e.target.value)} /></label>
    </div>
  )
}

export default function Configuracoes({ onSujo }: { onSujo?: (sujo: boolean) => void }): React.JSX.Element {
  const { chamar, tentar, informar } = useAviso()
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
  const ocupado = useRef(false)
  const arquivo = useRef<HTMLInputElement>(null)

  const carregar = useCallback(async () => {
    setFalhou(false)
    const [emp, cond, cfg, orc, lg, bd] = await Promise.all([
      chamar(window.api.lerEmpresa()), chamar(window.api.lerCondicoes()), chamar(window.api.lerConfig()),
      chamar(window.api.lerConfigOrcamento()), chamar(window.api.lerLogo()), chamar(window.sistema.infoBanco()),
    ])
    if (emp === undefined || cond === undefined || cfg === undefined || orc === undefined || lg === undefined || bd === undefined) { setFalhou(true); return }
    const f: Form = {
      empresa: emp, condicoes: cond.join('\n'),
      minimo: cfg.valorMinimo, passo: cfg.passoArredondamento, validade: orc.validadeDias, formas: orc.formasPagamento.join('\n'),
      prazo: orc.modeloPrazo, parado: orc.diasParado, proximaOs: orc.proximaOs, msgWhats: orc.mensagemWhatsapp, msgRetorno: orc.mensagemRetorno,
    }
    setSalvo(f); setForm(f); setCfgOrc(orc); setLogo(lg); setInfo(bd)
  }, [chamar])
  useEffect(() => { void carregar() }, [carregar])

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
        const cond = linhas(f.condicoes)
        if (!(await tentar(window.api.salvarEmpresa(e)))) return
        if (!(await tentar(window.api.salvarCondicoes(cond)))) return
        gravado = { ...f, empresa: e, condicoes: cond.join('\n') }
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
      informar('Configurações salvas.')
    } finally { ocupado.current = false }
  }

  // ---------- logo ----------
  function escolherLogo(e: React.ChangeEvent<HTMLInputElement>): void {
    const arq = e.target.files?.[0]
    e.target.value = ''
    if (!arq || ocupado.current) return
    ocupado.current = true
    const leitor = new FileReader()
    leitor.onerror = () => { ocupado.current = false; informar('Não foi possível ler a imagem.') }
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
    informar(`Backup criado: ${caminho.split(/[\\/]/).pop()}`)
    await recarregarInfo()
  })
  const abrirPasta = (): Promise<void> => executar(async () => { await tentar(window.sistema.abrirPastaBackup()) })

  const TEXTO_CONFIRMA: Record<Acao, { titulo: string; texto: string; sim: string }> = {
    trocar: { titulo: 'Trocar o banco de dados?', texto: 'Este computador passa a usar o arquivo que você escolher. O programa vai reiniciar.', sim: 'Escolher o arquivo' },
    criar: { titulo: 'Criar banco novo?', texto: 'O banco novo leva o cadastro, a empresa e as configurações deste computador, começa sem orçamentos e sem clientes, na OS 001. O programa vai reiniciar.', sim: 'Escolher a pasta' },
    restaurar: { titulo: 'Restaurar um backup?', texto: 'Você vai escolher o arquivo de backup e confirmar. Os dados atuais serão substituídos pelos do backup. O programa vai reiniciar.', sim: 'Escolher o backup' },
  }

  return (
    <>
      <Topo titulo="Configurações" />
      <div className="conf conf-grade">
        <nav className="cartao subnav" aria-label="Seções das configurações">
          {ABAS.map(([id, nome]) => (
            <button key={id} type="button" className={id === aba ? 'ativo' : ''} aria-current={id === aba ? 'page' : undefined} onClick={() => { setErro(''); setAba(id) }}>{nome}</button>
          ))}
        </nav>
        <div className="conf-col">
          {aba === 'empresa' && (
            <>
              <section className="cartao">
                <div className="cab2"><h3>Empresa</h3><span className="dica">aparece no PDF do cliente e no PDF interno</span></div>
                <div className="logo-box">
                  <img src={logo ?? logoPadrao} alt="Logo da empresa" />
                  <div>
                    <div className="logo-acoes">
                      <button type="button" className="btn mini" onClick={() => arquivo.current?.click()}>Trocar logo…</button>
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
                <div className="cab2"><h3>Condições do orçamento</h3><span className="dica">uma por linha · saem numeradas no PDF</span></div>
                <div className="form"><Area rotulo="Condições do orçamento" semRotulo valor={form.condicoes} onChange={(v) => mudar('condicoes', v)} linhasVisiveis={6} /></div>
              </section>
            </>
          )}

          {aba === 'orcamento' && (
            <section className="cartao">
              <div className="cab2"><h3>Orçamento</h3><span className="dica">vale para os orçamentos novos</span></div>
              <div className="form">
                <CampoReais rotulo="Valor mínimo do pedido" valor={form.minimo} onChange={(v) => mudar('minimo', v)} />
                <CampoReais rotulo="Passo de arredondamento" valor={form.passo} onChange={(v) => mudar('passo', v)} />
                <CampoNumerico rotulo="Validade padrão" sufixo="dias" valor={form.validade} onChange={(v) => mudar('validade', v)} ler={inteiro} formatar={String} />
                <CampoNumerico rotulo="Dias para um orçamento ficar parado" sufixo="dias" valor={form.parado} onChange={(v) => mudar('parado', v)} ler={inteiro} formatar={String} />
                <CampoNumerico rotulo="Próxima OS" valor={form.proximaOs} onChange={(v) => mudar('proximaOs', v)} ler={inteiro} formatar={String} />
                <Texto rotulo="Modelo de prazo" valor={form.prazo} onChange={(v) => mudar('prazo', v)} />
                <Area rotulo="Formas de pagamento" valor={form.formas} onChange={(v) => mudar('formas', v)} linhasVisiveis={4} />
              </div>
              <p className="nota">Formas de pagamento: uma por linha. No modelo de prazo, <code>{'{dias}'}</code> vira o maior prazo dos produtos. A próxima OS só pode aumentar (atual: {cfgOrc.proximaOs}).</p>
            </section>
          )}

          {aba === 'mensagens' && (
            <section className="cartao">
              <div className="cab2"><h3>Mensagens</h3><span className="dica">textos prontos do WhatsApp</span></div>
              <div className="form">
                <Area rotulo="Mensagem do WhatsApp" valor={form.msgWhats} onChange={(v) => mudar('msgWhats', v)} linhasVisiveis={5} />
                <Area rotulo="Mensagem de retorno" valor={form.msgRetorno} onChange={(v) => mudar('msgRetorno', v)} linhasVisiveis={5} />
              </div>
              <div className="nota marcadores">
                Marcadores aceitos nas duas mensagens:
                <ul>
                  <li><code>{'{cliente}'}</code> primeiro nome do cliente</li>
                  <li><code>{'{os}'}</code> número da OS</li>
                  <li><code>{'{total}'}</code> valor total do orçamento</li>
                </ul>
              </div>
            </section>
          )}

          {aba === 'aparencia' && (
            <section className="cartao">
              <div className="cab2"><h3>Aparência</h3><span className="dica">vale só para este computador</span></div>
              <div className="form">
                <div className="campo larga">
                  <span className="rot">Tema</span>
                  <div className="seg" role="group" aria-label="Tema">
                    {TEMAS.map(([id, nome]) => (
                      <button key={id} type="button" aria-pressed={tema === id} onClick={() => { escolherTema(id); setTema(id) }}>{nome}</button>
                    ))}
                  </div>
                </div>
              </div>
              <p className="nota">"Igual ao Windows" troca sozinho quando o Windows muda entre claro e escuro. Os PDFs continuam sempre claros, prontos para imprimir e mandar ao cliente.</p>
            </section>
          )}

          {aba === 'banco' && (
            <>
              <section className="cartao">
                <div className="cab2"><h3>Local do banco de dados</h3><span className="ok-pill">Conectado</span></div>
                <div className="form">
                  <div className="campo larga">
                    <label>Arquivo usado por este computador<input type="text" readOnly value={info.caminho} /></label>
                  </div>
                </div>
                <p className="nota">Os 3 computadores da loja devem apontar para o mesmo arquivo, na pasta compartilhada do computador do Josevaldo. Este caminho fica guardado só neste computador.</p>
                <div className="linha-acoes">
                  <button type="button" className="btn" onClick={() => setConfirmar('trocar')}>Escolher arquivo existente…</button>
                  <button type="button" className="btn" onClick={() => setConfirmar('criar')}>Criar banco novo numa pasta…</button>
                </div>
              </section>
              <section className="cartao">
                <div className="cab2"><h3>Backup</h3><span className="dica">{textoUltimoBackup(info.ultimoBackup)}</span></div>
                {info.revisarBackup && (
                  <p className="conf-erro" role="status">A configuração deste computador precisou ser refeita. Confira a pasta de backup e o backup automático abaixo e salve de novo.</p>
                )}
                <div className="form">
                  <div className="campo larga">
                    <label>Pasta de backup<input type="text" readOnly value={info.pastaBackup} /></label>
                  </div>
                  <label className="larga alternar">
                    <input type="checkbox" checked={info.backupAutomatico} onChange={(e) => void ligarAutomatico(e.target.checked)} />
                    <span className="toggle" aria-hidden />
                    <span>Fazer backup automático todo dia <b>neste computador</b> e guardar os últimos 30</span>
                  </label>
                </div>
                <p className="nota">Ligue o backup automático só no computador do Josevaldo, que fica sempre ligado. O sistema também faz um backup antes de restaurar e antes de atualizar o banco.</p>
                <div className="linha-acoes">
                  <button type="button" className="btn prim" onClick={() => void backupAgora()}>Fazer backup agora</button>
                  <button type="button" className="btn" onClick={() => void abrirPasta()}>Abrir pasta de backup</button>
                  <button type="button" className="btn" onClick={() => void escolherPasta()}>Escolher pasta…</button>
                  <button type="button" className="btn perigo" onClick={() => setConfirmar('restaurar')}>Restaurar um backup…</button>
                </div>
              </section>
            </>
          )}

          {temCampos(aba) && (
            <>
              {erro && <p className="conf-erro" role="alert">{erro}</p>}
              <div className="conf-rodape">
                <button type="button" className="btn" disabled={!abaSujo} onClick={descartar}>Descartar</button>
                <button type="button" className="btn prim" onClick={() => void salvar()}><Check aria-hidden /> Salvar configurações</button>
              </div>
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
