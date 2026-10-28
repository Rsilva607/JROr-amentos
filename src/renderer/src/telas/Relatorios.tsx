import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import { porcentagem } from '@shared/detalhe'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { formatarData, formatarOs, hojeLocal, ROTULO_STATUS } from '@shared/orcamento'
import { montarRelatorio, periodoDoMes, rotuloPeriodo } from '@shared/relatorios'
import type { Periodo, Relatorio } from '@shared/relatorios'
import { useAviso } from '../aviso'
import { CLASSE_ST } from '../comum'

type Filtro = 'todos' | 'producao' | 'entregue'
const FILTROS: { id: Filtro; rotulo: string }[] = [{ id: 'todos', rotulo: 'Todos' }, { id: 'producao', rotulo: 'Em produção' }, { id: 'entregue', rotulo: 'Entregues' }]
const PERSONALIZADO = 'personalizado'
const MESES_NA_LISTA = 12

const semSimbolo = (c: number): string => formatarNumero(c / 100, 2)
const dm = (iso: string): string => formatarData(iso).slice(0, 5)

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

export default function Relatorios({ onAbrir }: { onAbrir: (id: number) => void }): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const hoje = hojeLocal()
  const meses = useMemo(() => ultimosMeses(hoje), [hoje])
  const [escolha, setEscolha] = useState(meses[0])
  const [de, setDe] = useState(() => periodoDe(meses[0]).de)
  const [ate, setAte] = useState(() => periodoDe(meses[0]).ate)
  const [rel, setRel] = useState<Relatorio | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [gravando, setGravando] = useState(false)
  const ocupado = useRef(false)
  const pedido = useRef(0)

  const personalizado = escolha === PERSONALIZADO
  const invalido = personalizado && (!diaValido(de) || !diaValido(ate) || de > ate)
  const periodo: Periodo | null = invalido ? null : personalizado ? { de, ate } : periodoDe(escolha)
  const chave = periodo ? `${periodo.de}|${periodo.ate}` : ''

  useEffect(() => {
    // a resposta de um período antigo nunca sobrescreve a do período atual
    const minha = ++pedido.current
    if (!periodo) { setRel(null); setErro(false); setCarregando(false); return }
    setCarregando(true)
    void (async () => {
      let novo: Relatorio | null = null
      try {
        const d = await chamar(window.api.dadosRelatorio(periodo))
        if (d) novo = montarRelatorio(d)
      } catch { novo = null }
      if (minha !== pedido.current) return
      setRel(novo)
      setErro(novo === null)
      setCarregando(false)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, chamar])

  async function salvar(acao: (p: Periodo) => Promise<{ ok: true; valor: string | null } | { ok: false; erro: string }>): Promise<void> {
    if (ocupado.current || !periodo) return
    ocupado.current = true
    setGravando(true)
    try { await tentar(acao(periodo)) } finally { ocupado.current = false; setGravando(false) }
  }

  const pedidos = rel ? rel.pedidos.filter((p) => filtro === 'todos' || p.status === filtro) : []
  const maxForn = rel ? Math.max(1, ...rel.porFornecedor.map((f) => f.valor)) : 1
  const maxServ = rel ? Math.max(1, ...rel.servicos.map((s) => s.valor)) : 1
  const parado = gravando || !periodo

  return (
    <>
      <div className="topo">
        <h1>Relatórios</h1>
        <div className="rel-periodo">
          <select aria-label="Período" value={escolha} onChange={(e) => setEscolha(e.target.value)}>
            {meses.map((m) => <option key={m} value={m}>{rotuloPeriodo(periodoDe(m))}</option>)}
            <option value={PERSONALIZADO}>Personalizado</option>
          </select>
          {personalizado
            ? (
              <>
                <input type="date" aria-label="De" value={de} onChange={(e) => setDe(e.target.value)} />
                <input type="date" aria-label="Até" value={ate} onChange={(e) => setAte(e.target.value)} />
              </>
            )
            : periodo && <span className="rel-datas">{formatarData(periodo.de)} a {formatarData(periodo.ate)}</span>}
        </div>
        <div className="acoes">
          <button type="button" className="btn" disabled={parado} onClick={() => void salvar((p) => window.sistema.salvarCsv(p))}>Exportar Excel</button>
          <button type="button" className="btn" disabled={parado} onClick={() => void salvar((p) => window.sistema.salvarPdfRelatorio(p))}><FileText /> Imprimir relatório</button>
          <button type="button" className="btn prim" disabled={parado} onClick={() => void salvar((p) => window.sistema.salvarPdfMes(p))}><FileText /> PDF do mês (controle)</button>
        </div>
      </div>

      {invalido && <div className="rel-aviso" role="status">A data inicial precisa ser igual ou anterior à data final.</div>}
      {carregando && !rel && !invalido && <div className="rel-aviso" role="status">Carregando…</div>}
      {erro && !carregando && <div className="rel-erro" role="alert">Não foi possível carregar o relatório. Troque o período para tentar de novo.</div>}

      {rel && (
        <>
          <div className="kpis">
            <div className="kpi"><span className="lbl">Pedidos aprovados</span><b>{rel.aprovados}</b><small>de {rel.orcados} orçados · fechamento {rel.taxaFechamento}%</small></div>
            <div className="kpi"><span className="lbl">Faturamento</span><b>{formatarReais(rel.faturamento)}</b><small>orçado no período: {formatarReais(rel.orcadoValor)}</small></div>
            <div className="kpi"><span className="lbl">Lucro (mão de obra)</span><b className="dest">{formatarReais(rel.lucro)}</b><small>{porcentagem(rel.lucro, rel.faturamento)} do faturamento</small></div>
            <div className="kpi"><span className="lbl">Gasto com material</span><b>{formatarReais(rel.material)}</b><small>estimado · + {formatarReais(rel.instalacaoArte)} instalação e arte</small></div>
          </div>

          <div className="duas">
            <section className="cartao" aria-label="Gasto com material por fornecedor">
              <div className="cab2"><h3>Gasto com material por fornecedor</h3><span className="dica">estimado pelos pedidos aprovados</span></div>
              <table>
                <thead><tr><th>Fornecedor</th><th /><th className="n">Gasto</th><th className="n">%</th></tr></thead>
                <tbody>
                  {rel.porFornecedor.map((f) => (
                    <tr key={f.nome}>
                      <td><b>{f.nome}</b></td>
                      <td className="rel-meio"><div className="rel-barra"><i style={{ width: `${(f.valor / maxForn) * 100}%` }} /></div></td>
                      <td className="n">{semSimbolo(f.valor)}</td><td className="n">{porcentagem(f.valor, rel.material)}</td>
                    </tr>
                  ))}
                  {rel.porFornecedor.length === 0 && <tr><td colSpan={4} className="vazio">Sem material nos pedidos deste período.</td></tr>}
                  <tr className="rel-tot"><td>Total</td><td /><td className="n">{semSimbolo(rel.material)}</td><td className="n">{rel.material > 0 ? '100%' : '0%'}</td></tr>
                </tbody>
              </table>
            </section>
            <section className="cartao" aria-label="Serviços mais vendidos">
              <div className="cab2"><h3>Serviços mais vendidos</h3><span className="dica">por faturamento</span></div>
              <table>
                <thead><tr><th>Categoria</th><th className="n">Pedidos</th><th className="n">Faturamento</th></tr></thead>
                <tbody>
                  {rel.servicos.map((s) => (
                    <tr key={s.categoria}>
                      <td><b>{s.categoria}</b><div className="rel-barra"><i style={{ width: `${(s.valor / maxServ) * 100}%` }} /></div></td>
                      <td className="n">{s.pedidos}</td><td className="n">{semSimbolo(s.valor)}</td>
                    </tr>
                  ))}
                  {rel.servicos.length === 0 && <tr><td colSpan={3} className="vazio">Nenhum serviço vendido neste período.</td></tr>}
                </tbody>
              </table>
            </section>
          </div>

          <div className="duas">
            <section className="cartao" aria-label="Clientes que mais compram">
              <div className="cab2"><h3>Clientes que mais compram</h3><span className="dica">pedidos aprovados no período</span></div>
              <table>
                <thead><tr><th>Cliente</th><th className="n">Pedidos</th><th className="n">Total</th></tr></thead>
                <tbody>
                  {rel.clientes.map((c) => <tr key={c.nome}><td><b>{c.nome}</b></td><td className="n">{c.pedidos}</td><td className="n">{semSimbolo(c.valor)}</td></tr>)}
                  {rel.clientes.length === 0 && <tr><td colSpan={3} className="vazio">Nenhum pedido aprovado neste período.</td></tr>}
                </tbody>
              </table>
            </section>
            <section className="cartao" aria-label="Por atendente">
              <div className="cab2"><h3>Por atendente</h3><span className="dica">orçados × aprovados</span></div>
              <table>
                <thead><tr><th>Atendente</th><th className="n">Orçados</th><th className="n">Aprovados</th><th className="n">Fechamento</th><th className="n">Faturamento</th></tr></thead>
                <tbody>
                  {rel.atendentes.map((a) => (
                    <tr key={a.nome}><td><b>{a.nome}</b></td><td className="n">{a.orcados}</td><td className="n">{a.aprovados}</td><td className="n">{a.taxa}%</td><td className="n">{semSimbolo(a.valor)}</td></tr>
                  ))}
                  {rel.atendentes.length === 0 && <tr><td colSpan={5} className="vazio">Nenhum orçamento neste período.</td></tr>}
                </tbody>
              </table>
            </section>
          </div>

          <section className="cartao" aria-label="Pedidos aprovados no período">
            <div className="cab2">
              <h3>Pedidos aprovados no período</h3>
              <div className="filtros">
                {FILTROS.map((f) => (
                  <button key={f.id} type="button" className={`chip${filtro === f.id ? ' on' : ''}`} aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.rotulo}</button>
                ))}
              </div>
            </div>
            <table aria-label="Pedidos aprovados no período">
              <thead><tr><th>OS</th><th>Aprovado</th><th>Cliente</th><th>Atendente</th><th className="n">Total</th><th className="n">Material</th><th className="n">Lucro</th><th>Status</th></tr></thead>
              <tbody>
                {pedidos.map((p) => (
                  <tr key={p.id} className="clic" tabIndex={0} onClick={() => onAbrir(p.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter') onAbrir(p.id) }}>
                    <td>{formatarOs(p.os)}</td><td>{dm(p.aprovado)}</td>
                    <td><b>{p.clienteNome}</b><div className="sub">{p.resumoItens}</div></td>
                    <td>{p.atendente}</td>
                    <td className="n">{semSimbolo(p.total)}</td><td className="n">{semSimbolo(p.material)}</td><td className="n rel-lucro">{semSimbolo(p.lucro)}</td>
                    <td><span className={`st${CLASSE_ST[p.status]}`}>{ROTULO_STATUS[p.status]}</span></td>
                  </tr>
                ))}
                {pedidos.length === 0 && <tr><td colSpan={8} className="vazio">Nenhum pedido {filtro === 'todos' ? 'aprovado neste período' : 'nesta situação'}.</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  )
}
