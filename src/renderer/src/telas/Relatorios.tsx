import { useEffect, useMemo, useRef, useState } from 'react'
import { Banknote, ChartColumn, ChartNoAxesColumn, ChevronLeft, ChevronRight, ClipboardCheck, FileText, Hourglass, Package, PackageCheck, Printer, Sheet, Tag, TrendingUp, UserRound, Users, Wallet } from 'lucide-react'
import { porcentagem } from '@shared/detalhe'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { formatarData, formatarOs, hojeLocal, ROTULO_STATUS } from '@shared/orcamento'
import { mesesAte, montarCaixa, montarRelatorio, periodoDoMes, rotuloPeriodo } from '@shared/relatorios'
import type { Caixa, MovimentoCaixa, Periodo, Relatorio } from '@shared/relatorios'
import { variacaoPct } from '@shared/visual'
import { useAviso } from '../aviso'
import { CLASSE_ST } from '../comum'
import { Avatar, BarraDivisao, CartaoNumero, MiniGrafico, Progresso, Variacao } from '../componentes/Visual'
import { ICONES } from '../ui'
import { useLista } from '../useLista'
import { Numero, usePilula } from '../movimento'
import { Carregando, Vazio } from '../componentes/Estados'

type Filtro = 'todos' | 'producao' | 'entregue'
const FILTROS: { id: Filtro; rotulo: string }[] = [{ id: 'todos', rotulo: 'Todos' }, { id: 'producao', rotulo: 'Em produção' }, { id: 'entregue', rotulo: 'Entregues' }]
const PERSONALIZADO = 'personalizado'
const MESES_NA_LISTA = 12
const MESES_GRAFICO = 6
const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const COR_FORNECEDOR = ['var(--c)', 'var(--m)', 'var(--y)', 'var(--texto2)', 'var(--apagado)']
type Aba = 'servicos' | 'caixa'
const ABAS: { id: Aba; rotulo: string; explica: string }[] = [
  { id: 'servicos', rotulo: 'Serviços', explica: 'O valor inteiro de cada pedido conta no mês em que ele foi aprovado. Mostra lucro, material e o que mais vende.' },
  { id: 'caixa', rotulo: 'Caixa', explica: 'O dinheiro que entrou de verdade: a entrada no dia em que o pedido foi aprovado e o restante no dia em que foi entregue.' },
]
/** Entradas no gráfico do caixa: o mesmo ciano, mais claro que os restantes. */
const COR_ENTRADA = 'color-mix(in srgb, var(--c) 45%, var(--bg))'

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const dm = (iso: string): string => formatarData(iso).slice(0, 5)
const mesDe = (p: Periodo): number => Number(p.de.slice(5, 7)) - 1
const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`
const pct = (parte: number, todo: number): number => (todo > 0 ? Math.round((parte / todo) * 100) : 0)

/** Mês atual primeiro, depois os anteriores (AAAA-MM). */
function ultimosMeses(hoje: string): string[] {
  const [a, m] = hoje.split('-').map(Number)
  return Array.from({ length: MESES_NA_LISTA }, (_, k) => {
    const d = new Date(a, m - 1 - k, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}
const periodoDe = (mes: string): Periodo => { const [a, m] = mes.split('-').map(Number); return periodoDoMes(a, m) }
const diaValido = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v)

/** "24,9 mil" (ou "800" abaixo de mil reais). */
function emMil(c: number): string {
  const reais = c / 100
  return reais >= 1000 ? `${(reais / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : reais.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}
/** Menor passo 1, 2 ou 5 × 10^k que seja ≥ x. */
function passoRedondo(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x))
  return [1, 2, 5, 10].map((f) => f * p).find((v) => v >= x) as number
}

/** Colunas por mês: `total` é a altura da coluna e `base` a parte de baixo (cores: [topo, base]). */
function Colunas({ meses, rels, cores, frase }: {
  meses: Periodo[]; rels: { total: number; base: number }[]; cores: [string, string]; frase: [string, string]
}): React.JSX.Element {
  const W = 640, H = 210, ml = 44, mr = 8, mt = 22, mb = 26
  const maior = Math.max(...rels.map((r) => r.total))
  const passo = passoRedondo(maior / 2)
  const max = maior * 1.12
  const n = rels.length, slot = (W - ml - mr) / n, bw = slot * 0.5
  const y = (v: number): number => mt + (H - mt - mb) * (1 - v / max)
  const linhas = Array.from({ length: Math.floor(max / passo) + 1 }, (_, k) => k * passo)
  const melhor = rels.reduce((m, r, i) => (r.total > rels[m].total ? i : m), 0)
  const resumo = `${frase[0]} de ${MES_LONGO[mesDe(meses[0])]} a ${MES_LONGO[mesDe(meses[n - 1])]}; o melhor mês foi ${MES_LONGO[mesDe(meses[melhor])]}, com ${emMil(rels[melhor].total)} ${frase[1]}`
  return (
    <svg className="rel-colunas" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={resumo}>
      {linhas.map((v) => (
        <g key={v}>
          <line x1={ml} x2={W - mr} y1={y(v)} y2={y(v)} style={{ stroke: 'var(--borda)' }} strokeDasharray={v ? '3 4' : undefined} />
          {v > 0 && <text x={ml - 8} y={y(v) + 4} textAnchor="end" fontSize="10.5" style={{ fill: 'var(--texto3)' }}>{emMil(v)}</text>}
        </g>
      ))}
      {rels.map((r, i) => {
        const x = ml + slot * i + (slot - bw) / 2, ult = i === n - 1
        const base = Math.max(0, Math.min(r.base, r.total))
        return (
          <g key={i}>
            {/* cresce do chão ao abrir a tela; chave pela posição: ao trocar o período a coluna muda de altura em vez de nascer de novo */}
            <g className="col" style={{ animationDelay: `${i * 40}ms` }}>
              <rect x={x} y={y(r.total)} width={bw} height={y(base) - y(r.total)} rx="4" style={{ fill: cores[0], opacity: ult ? 0.9 : 0.35 }} />
              <rect x={x} y={y(base)} width={bw} height={y(0) - y(base)} style={{ fill: cores[1], opacity: ult ? 1 : 0.45 }} />
            </g>
            <text x={x + bw / 2} y={H - 8} textAnchor="middle" fontSize="11.5" fontWeight={ult ? 700 : 500} style={{ fill: ult ? 'var(--texto)' : 'var(--texto3)' }}>{MES_CURTO[mesDe(meses[i])]}</text>
            {ult && r.total > 0 && <text x={x + bw / 2} y={y(r.total) - 7} textAnchor="middle" fontSize="11.5" fontWeight="700" style={{ fill: 'var(--texto)' }}>{emMil(r.total)}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export default function Relatorios({ onAbrir }: { onAbrir: (id: number) => void }): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const hoje = hojeLocal()
  const meses = useMemo(() => ultimosMeses(hoje), [hoje])
  const [escolha, setEscolha] = useState(meses[0])
  const [de, setDe] = useState(() => periodoDe(meses[0]).de)
  const [ate, setAte] = useState(() => periodoDe(meses[0]).ate)
  const [rel, setRel] = useState<Relatorio | null>(null)
  // os meses vêm junto: ao trocar de período, o histórico antigo continua coerente até chegar o novo
  const [hist, setHist] = useState<{ meses: Periodo[]; rels: Relatorio[] } | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [gravando, setGravando] = useState(false)
  const ocupado = useRef(false)
  const pedido = useRef(0)
  const { lista: categorias } = useLista<{ nome: string; icone: string }>(() => window.api.listarCategorias())
  const [aba, setAba] = useState<Aba>('servicos')
  const [caixa, setCaixa] = useState<Caixa | null>(null)
  const [erroCaixa, setErroCaixa] = useState(false)
  const pedidoCaixa = useRef(0)
  const abasRef = usePilula<HTMLDivElement>()

  const personalizado = escolha === PERSONALIZADO
  const invalido = personalizado && (!diaValido(de) || !diaValido(ate) || de > ate)
  const periodo: Periodo | null = invalido ? null : personalizado ? { de, ate } : periodoDe(escolha)
  const chave = periodo ? `${personalizado ? 'p' : 'm'}|${periodo.de}|${periodo.ate}` : ''
  const historico = hist?.rels ?? null
  const mesesGrafico = hist?.meses ?? []

  useEffect(() => {
    // a resposta de um período antigo nunca sobrescreve a do período atual
    const minha = ++pedido.current
    if (!periodo) { setRel(null); setHist(null); setErro(false); setCarregando(false); return }
    setCarregando(true)
    // num mês da lista, carrega os 6 meses até ele (o último é o próprio mês) para comparar e desenhar o gráfico
    const periodos = personalizado ? [periodo] : mesesAte(periodo, MESES_GRAFICO)
    void (async () => {
      const montados = await Promise.all(periodos.map(async (p) => {
        try {
          const d = await chamar(window.api.dadosRelatorio(p), { leitura: true, tentarDeNovo: () => setTentativa((n) => n + 1) })
          return d ? montarRelatorio(d) : null
        } catch { return null }
      }))
      if (minha !== pedido.current) return
      const novo = montados[montados.length - 1]
      setRel(novo)
      setHist(!personalizado && montados.every((m) => m !== null) ? { meses: periodos, rels: montados as Relatorio[] } : null)
      setErro(novo === null)
      setCarregando(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, tentativa, chamar])

  // o caixa só é lido com a aba aberta; a resposta de um período antigo também não sobrescreve a do atual
  useEffect(() => {
    const minha = ++pedidoCaixa.current
    if (aba !== 'caixa') return
    // período novo (ou datas inválidas): não deixa os números do período anterior na tela
    setCaixa(null)
    setErroCaixa(false)
    if (!periodo) return
    void (async () => {
      let novo: Caixa | null = null
      try {
        const d = await chamar(window.api.dadosCaixa(periodo), { leitura: true, tentarDeNovo: () => setTentativa((n) => n + 1) })
        novo = d ? montarCaixa(d) : null
      } catch { /* fica null e mostra o erro */ }
      if (minha !== pedidoCaixa.current) return
      setCaixa(novo)
      setErroCaixa(novo === null)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, tentativa, chamar, aba])

  async function salvar(acao: (p: Periodo) => Promise<{ ok: true; valor: string | null } | { ok: false; erro: string }>): Promise<void> {
    if (ocupado.current || !periodo) return
    ocupado.current = true
    setGravando(true)
    try { await tentar(acao(periodo)) } finally { ocupado.current = false; setGravando(false) }
  }

  const iMes = meses.indexOf(escolha)
  const pedidos = rel ? rel.pedidos.filter((p) => filtro === 'todos' || p.status === filtro) : []
  const contagem = (f: Filtro): number => (rel ? rel.pedidos.filter((p) => f === 'todos' || p.status === f).length : 0)
  const maxServ = rel ? Math.max(1, ...rel.servicos.map((s) => s.valor)) : 1
  const parado = gravando || !periodo
  const anterior = historico ? historico[historico.length - 2] : null
  const nomeAnterior = anterior ? MES_LONGO[mesDe(mesesGrafico[mesesGrafico.length - 2])] : ''
  const noPeriodo = personalizado || !periodo ? 'no período' : `em ${MES_LONGO[mesDe(periodo)]}`
  const iconeDe = (categoria: string) => ICONES[categorias.find((c) => c.nome === categoria)?.icone ?? ''] ?? Tag
  // mais de 5 fornecedores: os 4 maiores e o resto junto em "Outros"
  const fornecedores = rel
    ? rel.porFornecedor.length > COR_FORNECEDOR.length
      ? [...rel.porFornecedor.slice(0, 4), { nome: 'Outros', valor: rel.porFornecedor.slice(4).reduce((s, f) => s + f.valor, 0) }]
      : rel.porFornecedor
    : []
  const dinheiro = rel
    ? [
        { rotulo: 'Lucro', valor: rel.lucro, cor: 'var(--lucro)' },
        { rotulo: 'Material', valor: Math.max(0, rel.material), cor: 'var(--c)' },
        { rotulo: 'Instalação e arte', valor: Math.max(0, rel.instalacaoArte), cor: 'var(--y)' },
      ]
    : []

  return (
    <>
      <div className="topo">
        <h1>Relatórios</h1>
        <div className="rel-periodo">
          <div className="rel-mes">
            <button type="button" aria-label="Mês anterior" disabled={personalizado || iMes >= meses.length - 1} onClick={() => setEscolha(meses[iMes + 1])}><ChevronLeft aria-hidden /></button>
            <label className="atual">
              <b>{personalizado ? 'Personalizado' : rotuloPeriodo(periodoDe(escolha))}</b>
              {!personalizado && periodo && <small>{dm(periodo.de)} a {dm(periodo.ate)}</small>}
              <select aria-label="Período" value={escolha} onChange={(e) => setEscolha(e.target.value)}>
                {meses.map((m) => <option key={m} value={m}>{rotuloPeriodo(periodoDe(m))}</option>)}
                <option value={PERSONALIZADO}>Personalizado</option>
              </select>
            </label>
            <button type="button" aria-label="Próximo mês" disabled={personalizado || iMes <= 0} onClick={() => setEscolha(meses[iMes - 1])}><ChevronRight aria-hidden /></button>
          </div>
          {personalizado && (
            <>
              <input type="date" aria-label="De" value={de} onChange={(e) => setDe(e.target.value)} />
              <input type="date" aria-label="Até" value={ate} onChange={(e) => setAte(e.target.value)} />
            </>
          )}
        </div>
        <div className="acoes">
          <button type="button" className="btn" disabled={parado} onClick={() => void salvar((p) => window.sistema.salvarCsv(p))}><Sheet /> Exportar Excel</button>
          <button type="button" className="btn" disabled={parado} onClick={() => void salvar((p) => window.sistema.salvarPdfRelatorio(p))}><Printer /> Imprimir relatório</button>
          <button type="button" className="btn prim" disabled={parado} onClick={() => void salvar((p) => window.sistema.salvarPdfMes(p))}><FileText /> PDF do mês (controle)</button>
        </div>
      </div>

      <div className="rel-abas">
      <div ref={abasRef} className="seg" role="tablist" aria-label="Relatórios">
        {ABAS.map((a) => (
          <button key={a.id} type="button" role="tab" id={`aba-${a.id}`} aria-controls={`painel-${a.id}`} aria-selected={aba === a.id}
            tabIndex={aba === a.id ? 0 : -1} className={aba === a.id ? 'ativo' : undefined} onClick={() => setAba(a.id)}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
              const outra = ABAS.find((b) => b.id !== a.id) as (typeof ABAS)[number]
              setAba(outra.id)
              document.getElementById(`aba-${outra.id}`)?.focus()
            }}>
            {a.rotulo}
          </button>
        ))}
      </div>
      <p className="dica">{ABAS.find((a) => a.id === aba)?.explica}</p>
      </div>

      {invalido && <div className="rel-aviso" role="status">A data inicial precisa ser igual ou anterior à data final.</div>}

      {aba === 'caixa' && (
        <div className="rel-painel" role="tabpanel" id="painel-caixa" aria-labelledby="aba-caixa">
          {!caixa && !erroCaixa && !invalido && <section className="cartao"><Carregando linhas={5} /></section>}
          {erroCaixa && <ErroLeitura titulo={`O caixa ${personalizado ? 'do período' : `de ${MES_LONGO[mesDe(periodo as Periodo)]}`} não carregou`} onTentar={() => setTentativa((n) => n + 1)} />}
          {caixa && periodo && <AbaCaixa caixa={caixa} personalizado={personalizado} onAbrir={onAbrir} />}
        </div>
      )}

      {aba === 'servicos' && <div className="rel-painel" role="tabpanel" id="painel-servicos" aria-labelledby="aba-servicos">
      {carregando && !rel && !invalido && <section className="cartao"><Carregando linhas={5} /></section>}
      {erro && !carregando && <ErroLeitura titulo={`O relatório ${personalizado ? 'do período' : `de ${MES_LONGO[mesDe(periodo as Periodo)]}`} não carregou`} onTentar={() => setTentativa((n) => n + 1)} />}

      {rel && (
        <>
          <div className="kpis">
            <CartaoNumero
              cor="c" icone={Banknote} rotulo="Faturamento" valor={<Numero valor={rel.faturamento} formatar={formatarReais} />}
              lado={historico && <MiniGrafico valores={historico.map((h) => h.faturamento)} cor="var(--c)" />}
              rodape={anterior
                ? <><small>vs {formatarReais(anterior.faturamento)} em {nomeAnterior}</small><Variacao pct={variacaoPct(rel.faturamento, anterior.faturamento)} /></>
                : <small>orçado no período: {formatarReais(rel.orcadoValor)}</small>}
            />
            <CartaoNumero
              cor="lucro" icone={TrendingUp} rotulo="Lucro" valor={<Numero valor={rel.lucro} formatar={formatarReais} />} destaque={rel.lucro < 0 ? 'alerta' : 'lucro'}
              lado={historico && <MiniGrafico valores={historico.map((h) => h.lucro)} cor="var(--lucro)" />}
              rodape={<><small>{porcentagem(rel.lucro, rel.faturamento)} do faturamento</small>{anterior && <Variacao pct={variacaoPct(rel.lucro, anterior.lucro)} />}</>}
            />
            <CartaoNumero
              cor="m" icone={ClipboardCheck} rotulo="Pedidos aprovados"
              valor={<><Numero valor={rel.aprovados} /> <small className="rel-de">de {rel.orcados}</small></>}
              lado={anterior && <Pontos dif={rel.taxaFechamento - anterior.taxaFechamento} />}
              progresso={rel.taxaFechamento}
              rodape={<small>{rel.taxaFechamento}% de fechamento{anterior && ` · ${nomeAnterior} foi ${anterior.taxaFechamento}%`}</small>}
            />
            <CartaoNumero
              cor="y" icone={Package} rotulo="Gasto com material" valor={<Numero valor={rel.material} formatar={formatarReais} />}
              lado={<span className="tag est">estimado</span>}
              rodape={<><small>+ {formatarReais(rel.instalacaoArte)} instalação e arte</small>{anterior && <Variacao pct={variacaoPct(rel.material, anterior.material)} neutro />}</>}
            />
          </div>

          <div className={`rel-linha${historico ? '' : ' so'}`}>
            {historico && (
              <section className="cartao rel-cartao" aria-label="Últimos 6 meses">
                <div className="rel-cab">
                  <div><h3>Últimos 6 meses</h3><span className="dica">cada coluna é o faturamento do mês; a parte verde é o lucro</span></div>
                  <div className="divisao-legenda"><span><i style={{ background: 'var(--lucro)' }} />Lucro</span><span><i style={{ background: 'var(--c)' }} />Material, instalação e arte</span></div>
                </div>
                <div className="rel-corpo">
                  {historico.some((h) => h.faturamento > 0)
                    ? <Colunas meses={mesesGrafico} rels={historico.map((h) => ({ total: h.faturamento, base: h.lucro }))} cores={['var(--c)', 'var(--lucro)']} frase={['Faturamento e lucro', 'faturados']} />
                    : <Vazio pequeno icone={ChartColumn} titulo="Sem faturamento nos últimos 6 meses" />}
                </div>
              </section>
            )}
            <section className="cartao rel-cartao" aria-label="Para onde foi o dinheiro">
              <div className="rel-cab"><div><h3>Para onde foi o dinheiro</h3><span className="dica">divisão do faturamento {personalizado ? 'do período' : `de ${MES_LONGO[mesDe(periodo as Periodo)]}`}</span></div></div>
              <div className="rel-corpo">
                {rel.faturamento > 0
                  ? (
                    <>
                      <BarraDivisao partes={dinheiro.filter((d) => d.valor > 0)} />
                      <ul className="rel-itens">
                        {dinheiro.map((d) => <li key={d.rotulo}><i style={{ background: d.cor }} /><span>{d.rotulo}</span><span className="pc">{pct(d.valor, rel.faturamento)}%</span><span className="v">{formatarReais(d.valor)}</span></li>)}
                      </ul>
                      <div className="rel-frase">{rel.lucro < 0 ? 'Neste período o desconto passou do lucro, que ficou negativo.' : <>De cada <b className="forte">R$ 100</b> que entraram {noPeriodo}, <b>R$ {pct(rel.lucro, rel.faturamento)}</b> ficaram de lucro.</>}</div>
                    </>
                  )
                  : <Vazio pequeno icone={Banknote} titulo="Sem faturamento neste período" />}
              </div>
            </section>
          </div>

          <div className="rel-linha meio">
            <section className="cartao rel-cartao" aria-label="Serviços mais vendidos">
              <div className="rel-cab"><div><h3>Serviços mais vendidos</h3><span className="dica">por faturamento</span></div></div>
              <div className="rel-corpo">
                <ul className="rel-barras">
                  {rel.servicos.map((s, i) => {
                    const Ic = iconeDe(s.categoria)
                    return (
                      <li key={s.categoria}>
                        <span className="ic-cel"><Ic aria-hidden /></span>
                        <div>
                          <div className="topo2"><b>{s.categoria}<small>{plural(s.pedidos, 'pedido', 'pedidos')}</small></b><span>{formatarReais(s.valor)}</span></div>
                          <div className="trilho"><i style={{ width: `${(s.valor / maxServ) * 100}%`, background: i === 0 ? 'var(--texto)' : 'var(--texto2)', opacity: i === 0 ? 1 : 0.55 }} /></div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                {rel.servicos.length === 0 && <Vazio pequeno icone={Tag} titulo="Nenhum serviço vendido neste período" />}
              </div>
            </section>
            <section className="cartao rel-cartao" aria-label="Gasto com material por fornecedor">
              <div className="rel-cab"><div><h3>Gasto com material por fornecedor</h3><span className="dica">estimado pelos pedidos aprovados · total {formatarReais(rel.material)}{rel.porFornecedor.some((f) => f.terceirizado !== 0) && ' · inclui terceirizado'}</span></div></div>
              <div className="rel-corpo">
                {fornecedores.length > 0
                  ? (
                    <>
                      <BarraDivisao partes={fornecedores.map((f, i) => ({ rotulo: f.nome, valor: Math.max(0, f.valor), cor: COR_FORNECEDOR[i] }))} />
                      <ul className="rel-itens">
                        {fornecedores.map((f, i) => <li key={i}><i style={{ background: COR_FORNECEDOR[i] }} /><span><b>{f.nome}</b></span><span className="pc">{porcentagem(f.valor, rel.material)}</span><span className="v">{formatarReais(f.valor)}</span></li>)}
                      </ul>
                    </>
                  )
                  : <Vazio pequeno icone={Package} titulo="Sem material nos pedidos deste período" />}
              </div>
            </section>
          </div>

          <div className="rel-linha meio">
            <section className="cartao rel-cartao" aria-label="Clientes que mais compram">
              <div className="rel-cab"><div><h3>Clientes que mais compram</h3><span className="dica">pedidos aprovados no período</span></div></div>
              <div className="rel-corpo">
                <ol className="rel-rank">
                  {rel.clientes.map((c, i) => (
                    <li key={c.nome}>
                      <span className="pos">{i + 1}º</span><Avatar nome={c.nome} indice={i} />
                      <span className="nome"><b>{c.nome}</b><small>{plural(c.pedidos, 'pedido', 'pedidos')}</small></span>
                      <span className="v">{formatarReais(c.valor)}</span>
                    </li>
                  ))}
                </ol>
                {rel.clientes.length === 0 && <Vazio pequeno icone={Users} titulo="Nenhum pedido aprovado neste período" />}
              </div>
            </section>
            <section className="cartao rel-cartao" aria-label="Por atendente">
              <div className="rel-cab"><div><h3>Por atendente</h3><span className="dica">quantos orçamentos viraram pedido</span></div></div>
              <div className="rel-corpo">
                <div className="rel-equipe">
                  {rel.atendentes.map((a, i) => (
                    <div key={a.nome} className="rel-pessoa">
                      <Avatar nome={a.nome} indice={i} />
                      <div className="meio2">
                        <b>{a.nome}</b>
                        <small>{a.aprovados} de {plural(a.orcados, 'orçamento aprovado', 'orçamentos aprovados')} · {a.taxa}%</small>
                        <Progresso pct={a.taxa} cor="var(--ok-ponto)" />
                      </div>
                      <div className="dir"><b>{formatarReais(a.valor)}</b><small>faturado</small></div>
                    </div>
                  ))}
                </div>
                {rel.atendentes.length === 0 && <Vazio pequeno icone={UserRound} titulo="Nenhum orçamento neste período" />}
              </div>
            </section>
          </div>

          <section className="cartao" aria-label="Pedidos aprovados no período">
            <div className="cab2">
              <h3>Pedidos aprovados no período</h3>
              <div className="filtros">
                {FILTROS.map((f) => (
                  <button key={f.id} type="button" className={`chip${filtro === f.id ? ' on' : ''}`} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
                    {f.rotulo}<span className="q" aria-hidden>{contagem(f.id)}</span>
                  </button>
                ))}
              </div>
            </div>
            <table aria-label="Pedidos aprovados no período" className="rel-tab">
              <thead><tr><th>OS</th><th>Aprovado</th><th>Cliente</th><th>Atendente</th><th className="n">Total</th><th className="n">Material</th><th className="n">Lucro</th><th>Status</th></tr></thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={p.id} className="clic" tabIndex={0} onClick={() => onAbrir(p.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter') onAbrir(p.id) }}>
                    <td className="rel-os">{formatarOs(p.os)}</td><td>{dm(p.aprovado)}</td>
                    <td><b>{p.clienteNome}</b><div className="sub">{p.resumoItens}</div></td>
                    <td>{p.atendente}</td>
                    <td className="n total">{semSimbolo(p.total)}</td><td className="n mat">{semSimbolo(p.material)}</td><td className="n rel-lucro">{semSimbolo(p.lucro)}</td>
                    <td><span className={`st${CLASSE_ST[p.status]}`}>{ROTULO_STATUS[p.status]}</span></td>
                  </tr>
                ))}
                {pedidos.length === 0 && <tr><td colSpan={8} className="vazio">Nenhum pedido {filtro === 'todos' ? 'aprovado neste período' : 'nesta situação'}.</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
      </div>}
    </>
  )
}

function ErroLeitura({ titulo, onTentar }: { titulo: string; onTentar: () => void }): React.JSX.Element {
  return (
    <div className="erro-bloco" role="alert">
      <span className="ico" aria-hidden><ChartNoAxesColumn /></span>
      <div>
        <b>{titulo}</b>
        <p>Nada foi perdido, foi só a leitura que falhou. Tente de novo ou troque o período.</p>
        <button type="button" className="btn peq prim" onClick={onTentar}>Tentar de novo</button>
      </div>
    </div>
  )
}

const tipoCaixa = (m: MovimentoCaixa): string => (m.tipo === 'entrada' ? `Entrada ${m.entradaPct}%` : 'Restante')

/** Aba Caixa: o dinheiro que entrou de verdade no período (montarCaixa) e o que fica para depois. */
function AbaCaixa({ caixa, personalizado, onAbrir }: { caixa: Caixa; personalizado: boolean; onAbrir: (id: number) => void }): React.JSX.Element {
  const p = caixa.periodo
  const noMes = personalizado ? 'no período' : `em ${MES_LONGO[mesDe(p)]}`
  // uma bolinha por pedido que esperava o restante: cheia = restante recebido no período, vazia = ainda falta
  const pagos = caixa.movimentos.filter((m) => m.tipo === 'restante')
  const abrir = (id: number) => ({ className: 'clic', tabIndex: 0, onClick: () => onAbrir(id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') onAbrir(id) } })
  return (
    <>
      <div className="kpis">
        <CartaoNumero cor="c" icone={Wallet} rotulo={personalizado ? 'Recebido no período' : `Recebido em ${MES_LONGO[mesDe(p)]}`}
          valor={<Numero valor={caixa.recebido} formatar={formatarReais} />} rodape={<small>dinheiro que entrou de verdade</small>} />
        <CartaoNumero cor="lucro" icone={Banknote} rotulo="Entradas" valor={<Numero valor={caixa.entradas.valor} formatar={formatarReais} />}
          rodape={<small>{plural(caixa.entradas.pedidos, 'pedido aprovado', 'pedidos aprovados')}</small>} />
        <CartaoNumero cor="m" icone={PackageCheck} rotulo="Restantes" valor={<Numero valor={caixa.restantes.valor} formatar={formatarReais} />}
          rodape={<small>{plural(caixa.restantes.pedidos, 'pedido entregue', 'pedidos entregues')}</small>} />
        <CartaoNumero cor="y" icone={Hourglass} rotulo={personalizado ? 'Fica para depois' : 'Fica para o mês que vem'} valor={<Numero valor={caixa.aReceberTotal} formatar={formatarReais} />}
          rodape={<small>restante de {plural(caixa.aReceber.length, 'pedido', 'pedidos')} em produção</small>} />
      </div>

      <div className="rel-linha caixa">
        <section className="cartao rel-cartao" aria-label="Dinheiro que entrou">
          <div className="rel-cab"><div><h3>Dinheiro que entrou</h3><span className="dica">a entrada conta no dia da aprovação e o restante no dia da entrega</span></div></div>
          <div className="rel-corpo">
            {caixa.movimentos.length > 0
              ? (
                <>
                  {!personalizado && <DiasCaixa periodo={p} movimentos={caixa.movimentos} />}
                  <table className="rel-tab" aria-label="Dinheiro que entrou">
                    <thead><tr><th>Dia</th><th>OS</th><th>Cliente</th><th>O que entrou</th><th className="n">Valor</th></tr></thead>
                    <tbody>
                      {caixa.movimentos.map((m) => (
                        <tr key={`${m.id}-${m.tipo}`} {...abrir(m.id)}>
                          <td>{dm(m.dia)}</td><td><span className="os-tag">{formatarOs(m.os)}</span></td><td><b>{m.clienteNome}</b></td>
                          <td><span className={`tag${m.tipo === 'restante' ? ' rs' : ''}`}>{tipoCaixa(m)}</span></td><td className="n total">{formatarReais(m.valor)}</td>
                        </tr>
                      ))}
                      <tr className="tot"><td colSpan={4}>Total recebido</td><td className="n">{formatarReais(caixa.recebido)}</td></tr>
                    </tbody>
                  </table>
                </>
              )
              : <Vazio pequeno icone={Wallet} titulo={`Nenhum dinheiro entrou ${noMes}`} />}
          </div>
        </section>

        <div className="rel-coluna">
          {!personalizado && (
            <section className="cartao rel-cartao" aria-label="Últimos 6 meses">
              <div className="rel-cab">
                <div><h3>Últimos 6 meses</h3><span className="dica">quanto entrou em cada mês</span></div>
                <div className="divisao-legenda"><span><i style={{ background: COR_ENTRADA }} />Entradas</span><span><i style={{ background: 'var(--c)' }} />Restantes</span></div>
              </div>
              <div className="rel-corpo">
                {caixa.historico.some((h) => h.entradas + h.restantes > 0)
                  ? <Colunas meses={caixa.historico.map((h) => h.periodo)} rels={caixa.historico.map((h) => ({ total: h.entradas + h.restantes, base: h.restantes }))}
                      cores={[COR_ENTRADA, 'var(--c)']} frase={['Dinheiro que entrou', 'recebidos']} />
                  : <Vazio pequeno icone={ChartColumn} titulo="Nenhum dinheiro entrou nos últimos 6 meses" />}
              </div>
            </section>
          )}
          <section className="cartao rel-cartao" aria-label="Fica para o mês que vem">
            <div className="rel-cab"><div><h3>{personalizado ? 'Fica para depois' : 'Fica para o mês que vem'}</h3><span className="dica">pedidos em produção: a entrada já veio, falta o restante</span></div></div>
            <div className="rel-corpo">
              {pagos.length + caixa.aReceber.length > 0 && (
                <div className="rel-bolinhas">
                  <div role="img" aria-label={`${pagos.length} de ${pagos.length + caixa.aReceber.length} restantes já recebidos ${noMes}`}>
                    {pagos.map((m) => <i key={`p${m.id}`} className="cheia" title={`OS ${formatarOs(m.os)} · recebido ${dm(m.dia)}`} />)}
                    {caixa.aReceber.map((a) => <i key={`a${a.id}`} title={`OS ${formatarOs(a.os)} · falta ${formatarReais(a.falta)}`} />)}
                  </div>
                  <small aria-hidden>{plural(pagos.length, 'recebido', 'recebidos')} · {caixa.aReceber.length} esperando</small>
                </div>
              )}
              {caixa.aReceber.length > 0
                ? (
                  <table className="rel-tab" aria-label="Fica para o mês que vem">
                    <thead><tr><th>OS</th><th>Cliente</th><th>Aprovado</th><th className="n">Falta receber</th></tr></thead>
                    <tbody>
                      {caixa.aReceber.map((a) => (
                        <tr key={a.id} {...abrir(a.id)}>
                          <td><span className="os-tag">{formatarOs(a.os)}</span></td><td><b>{a.clienteNome}</b></td><td>{dm(a.aprovado)}</td><td className="n total">{formatarReais(a.falta)}</td>
                        </tr>
                      ))}
                      <tr className="tot"><td colSpan={3}>Total a receber</td><td className="n">{formatarReais(caixa.aReceberTotal)}</td></tr>
                    </tbody>
                  </table>
                )
                : <Vazio pequeno icone={Hourglass} titulo="Nenhum restante esperando" />}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

/** Barras por dia do mês; a barra sob o mouse (ou com foco) acende e o valor do dia aparece em cima. */
function DiasCaixa({ periodo, movimentos }: { periodo: Periodo; movimentos: MovimentoCaixa[] }): React.JSX.Element {
  const [ativo, setAtivo] = useState<number | null>(null)
  const mes = periodo.de.slice(5, 7)
  const porDia = Array.from({ length: Number(periodo.ate.slice(8, 10)) }, (_, k) =>
    movimentos.filter((m) => Number(m.dia.slice(8, 10)) === k + 1).reduce((s, m) => s + m.valor, 0))
  const maior = Math.max(1, ...porDia)
  const nome = (k: number): string => `${String(k + 1).padStart(2, '0')}/${mes}`
  return (
    <div className="rel-dias">
      <div className="rel-dias-valor" aria-live="polite">
        {ativo === null ? <span>Passe o mouse num dia para ver quanto entrou</span> : <><b>{nome(ativo)}</b> {formatarReais(porDia[ativo])}</>}
      </div>
      <div className={`rel-dias-barras${ativo === null ? '' : ' acesa'}`} onMouseLeave={() => setAtivo(null)}>
        {porDia.map((v, k) => (
          <div key={k} className={`d${ativo === k ? ' on' : ''}`} onMouseEnter={() => setAtivo(k)}
            {...(v > 0 && { tabIndex: 0, role: 'img', 'aria-label': `${nome(k)}: ${formatarReais(v)}`, onFocus: () => setAtivo(k), onBlur: () => setAtivo(null) })}>
            <i style={{ height: v > 0 ? `${Math.max(4, (v / maior) * 100)}%` : 0 }} />
            <span aria-hidden>{k === 0 || (k + 1) % 5 === 0 ? k + 1 : ''}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Diferença da taxa de fechamento em pontos: "▲ 6 pts". */
function Pontos({ dif }: { dif: number }): React.JSX.Element {
  const classe = dif > 0 ? 'sobe' : dif < 0 ? 'desce' : 'neutro'
  return <span className={`variacao ${classe}`}>{dif === 0 ? '= 0 pts' : `${dif > 0 ? '▲' : '▼'} ${Math.abs(dif)} ${Math.abs(dif) === 1 ? 'pt' : 'pts'}`}</span>
}
