import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MessageCircle, Plus } from 'lucide-react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import {
  dataLocal, diasParado, estaParado, formatarData, formatarOs, hojeLocal, linkWhatsapp, mensagemRetorno, numerosInicio,
} from '@shared/orcamento'
import type { ConfigOrcamento, ItemListaOrcamento } from '@shared/orcamento'
import { atendenteLembrado } from '../atendente'
import { useAviso } from '../aviso'
import { Dialogo } from '../ui'

const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

function saudacao(): string {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

const dm = (iso: string): string => formatarData(dataLocal(iso)).slice(0, 5)

export default function Inicio({ onNovo, onAbrir }: { onNovo: () => void; onAbrir: (id: number) => void }): React.JSX.Element {
  const { chamar, tentar, informar } = useAviso()
  const [lista, setLista] = useState<ItemListaOrcamento[]>([])
  const [cfg, setCfg] = useState<ConfigOrcamento | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [entregando, setEntregando] = useState<ItemListaOrcamento | null>(null)
  const ocupado = useRef(false)
  const hoje = hojeLocal()

  const carregar = useCallback(async () => {
    const [l, c] = [await chamar(window.api.listarOrcamentos()), await chamar(window.api.lerConfigOrcamento())]
    if (l) setLista(l)
    if (c) setCfg(c)
    if (l && c) setCarregado(true)
  }, [chamar])
  useEffect(() => { void carregar() }, [carregar])

  const numeros = useMemo(() => (cfg ? numerosInicio(lista, hoje, cfg) : null), [lista, hoje, cfg])
  const parados = useMemo(
    () => (cfg ? lista.filter((o) => estaParado(o, hoje, cfg)).sort((a, b) => (diasParado(b, hoje) ?? 0) - (diasParado(a, hoje) ?? 0)) : []),
    [lista, hoje, cfg],
  )
  const producao = useMemo(
    () => lista.filter((o) => o.status === 'producao').sort((a, b) => (a.aprovadoEm ?? '').localeCompare(b.aprovadoEm ?? '')),
    [lista],
  )

  async function chamarCliente(o: ItemListaOrcamento): Promise<void> {
    if (!cfg || ocupado.current) return
    ocupado.current = true
    try { await chamarWhatsapp(o, cfg) } finally { ocupado.current = false }
  }
  async function chamarWhatsapp(o: ItemListaOrcamento, cfg: ConfigOrcamento): Promise<void> {
    const url = linkWhatsapp(o.telefone, mensagemRetorno(cfg.mensagemRetorno, o))
    if (url === null) { informar('Informe o WhatsApp do cliente com DDD'); return }
    if (!(await tentar(window.sistema.abrirWhatsapp(url)))) return
    // o contato já aconteceu; se o registro falhar, só o aviso de parado fica sem zerar
    try { await window.api.registrarEnvio(o.id) } catch { /* segue */ }
    await carregar()
  }
  async function entregar(o: ItemListaOrcamento): Promise<void> {
    // a lista não traz a versão: lê a atual do orçamento (se mudou em outro computador, o conflito aparece no aviso)
    if (ocupado.current) return
    ocupado.current = true
    try {
      const atual = await chamar(window.api.lerOrcamento(o.id))
      if (atual && await tentar(window.api.mudarStatus(o.id, 'entregue', atual.versao))) await carregar()
    } finally { ocupado.current = false }
  }

  const atendente = atendenteLembrado()
  const data = `${DIAS_SEMANA[new Date().getDay()]}, ${formatarData(hoje)}`

  return (
    <>
      <div className="topo">
        <h1>{atendente ? `${saudacao()}, ${atendente}` : saudacao()}</h1>
        <span className="inicio-data">{data}</span>
        <div className="acoes"><button type="button" className="btn prim" onClick={onNovo}><Plus /> Novo orçamento <span className="kbd">Ctrl+N</span></button></div>
      </div>
      {numeros && cfg && (
        <div className="kpis">
          <div className="kpi"><span className="lbl">Aguardando resposta</span><b>{numeros.aguardando}</b><small>{formatarReais(numeros.valorAguardando)} orçados</small></div>
          <div className="kpi"><span className="lbl">Parados há mais de {cfg.diasParado} dias</span><b className={numeros.parados > 0 ? 'alerta' : ''}>{numeros.parados}</b><small>{formatarReais(numeros.valorParados)} para recuperar</small></div>
          <div className="kpi"><span className="lbl">Em produção</span><b>{numeros.producao}</b><small>aguardando entrega</small></div>
          <div className="kpi"><span className="lbl">Aprovados no mês</span><b>{numeros.aprovadosMes}</b><small>taxa de fechamento {numeros.taxaFechamentoMes}%</small></div>
        </div>
      )}
      <div className="duas">
        <section className="cartao">
          <div className="cab2"><h3>Orçamentos parados</h3><span className="dica">{cfg ? `sem resposta há mais de ${cfg.diasParado} dias` : ''}</span></div>
          {carregado && parados.length === 0
            ? <div className="vazio">Nenhum orçamento parado 🎉</div>
            : (
              <table>
                <thead><tr><th>Nº</th><th>Cliente</th><th className="n">Total</th><th>Parado</th><th /></tr></thead>
                <tbody>
                  {parados.map((o) => {
                    const dias = diasParado(o, hoje) ?? 0
                    return (
                      <tr key={o.id} className="clic" onClick={() => onAbrir(o.id)}>
                        <td>{formatarOs(o.os)}</td>
                        <td><b>{o.clienteNome || 'sem nome'}</b><div className="sub">{o.resumoItens} · {o.ultimoEnvio ? `enviado ${dm(o.ultimoEnvio)}` : `criado ${dm(o.data)}`}</div></td>
                        <td className="n">{formatarNumero(o.total / 100, 2)}</td>
                        <td><span className={`dias${cfg && dias > cfg.diasParado * 2 ? ' forte' : ''}`}>{dias} {dias === 1 ? 'dia' : 'dias'}</span></td>
                        <td className="n">
                          <button type="button" className="btn mini zap" onClick={(e) => { e.stopPropagation(); void chamarCliente(o) }}><MessageCircle /> Chamar</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
        </section>
        <section className="cartao">
          <div className="cab2"><h3>Em produção</h3><span className="dica">aprovados aguardando entrega</span></div>
          {carregado && producao.length === 0
            ? <div className="vazio">Nada em produção</div>
            : (
              <table>
                <thead><tr><th>OS</th><th>Cliente</th><th>Aprovado</th><th /></tr></thead>
                <tbody>
                  {producao.map((o) => (
                    <tr key={o.id} className="clic" onClick={() => onAbrir(o.id)}>
                      <td>{formatarOs(o.os)}</td>
                      <td><b>{o.clienteNome || 'sem nome'}</b><div className="sub">{o.resumoItens}</div></td>
                      <td>{o.aprovadoEm ? dm(o.aprovadoEm) : ''}</td>
                      <td className="n"><button type="button" className="btn mini" onClick={(e) => { e.stopPropagation(); setEntregando(o) }}>Entregue</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </section>
      </div>
      {entregando && (
        <Dialogo titulo="Marcar como entregue?" estreito onFechar={() => setEntregando(null)}
          rodape={<>
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setEntregando(null)}>Voltar</button>
            <button type="button" className="btn prim" onClick={() => { const o = entregando; setEntregando(null); void entregar(o) }}>Confirmar entrega</button>
          </>}>
          <p style={{ margin: 0 }}>Pedido {formatarOs(entregando.os)} de {entregando.clienteNome || 'sem nome'}. Depois de entregue, não pode mais voltar para produção.</p>
        </Dialogo>
      )}
    </>
  )
}
