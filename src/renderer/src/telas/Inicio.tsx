import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Clock, MessageCircle, Plus, SquareCheck, TriangleAlert, Truck } from 'lucide-react'
import { formatarReais } from '@shared/dinheiro'
import {
  dataLocal, diasParado, estaParado, formatarData, formatarOs, hojeLocal, linkWhatsapp, mensagemRetorno, numerosInicio,
} from '@shared/orcamento'
import type { ConfigOrcamento, ItemListaOrcamento } from '@shared/orcamento'
import { diasEntre, haQuanto } from '@shared/visual'
import { atendenteLembrado } from '../atendente'
import { useAviso } from '../aviso'
import { Avatar, CartaoNumero } from '../componentes/Visual'
import { Dialogo } from '../ui'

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
  const agora = new Date()
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const mes = agora.toLocaleDateString('pt-BR', { month: 'long' })
  const maisAntigo = producao[0]?.aprovadoEm ? diasEntre(producao[0].aprovadoEm, hoje) : null

  return (
    <>
      <div className="topo">
        <h1>{atendente ? `${saudacao()}, ${atendente}` : saudacao()}</h1>
        <span className="ini-data">{data.charAt(0).toUpperCase() + data.slice(1)}</span>
        <div className="acoes"><button type="button" className="btn prim" onClick={onNovo}><Plus /> Novo orçamento <span className="kbd">Ctrl+N</span></button></div>
      </div>
      {numeros && cfg && (
        <div className="kpis">
          <CartaoNumero cor="c" icone={Clock} rotulo="Aguardando resposta" valor={numeros.aguardando}
            lado={<span className="variacao neutro">{formatarReais(numeros.valorAguardando)}</span>}
            rodape={<small>orçamentos enviados ao cliente</small>} />
          <CartaoNumero cor="m" icone={TriangleAlert} rotulo={`Parados há mais de ${cfg.diasParado} dias`} valor={numeros.parados}
            destaque={numeros.parados > 0 ? 'alerta' : undefined}
            lado={<span className="variacao desce">{formatarReais(numeros.valorParados)}</span>}
            rodape={<small>para recuperar com uma mensagem</small>} />
          <CartaoNumero cor="y" icone={Truck} rotulo="Em produção" valor={numeros.producao}
            lado={maisAntigo !== null && <span className="variacao neutro">o mais antigo: {maisAntigo === 1 ? '1 dia' : `${maisAntigo} dias`}</span>}
            rodape={<small>aguardando entrega</small>} />
          <CartaoNumero cor="lucro" icone={SquareCheck} rotulo="Aprovados no mês" valor={numeros.aprovadosMes}
            lado={<span className="variacao sobe">{numeros.taxaFechamentoMes}%</span>} progresso={numeros.taxaFechamentoMes}
            rodape={<small>taxa de fechamento de {mes}</small>} />
        </div>
      )}
      <div className="ini-linha">
        <section className="cartao ini-cartao">
          <div className="ini-cab">
            <div><h3>Para chamar hoje</h3><span className="dica">{cfg ? `orçamentos sem resposta há mais de ${cfg.diasParado} dias · os mais antigos primeiro` : ''}</span></div>
            {numeros && numeros.valorParados > 0 && <span className="ini-total"><b>{formatarReais(numeros.valorParados)}</b> parados</span>}
          </div>
          {carregado && parados.length === 0
            ? <div className="vazio">Nenhum orçamento parado</div>
            : (
              <ul className="ini-lista">
                {parados.map((o, i) => {
                  const dias = diasParado(o, hoje) ?? 0
                  return (
                    <li key={o.id} onClick={() => onAbrir(o.id)}>
                      <Avatar nome={o.clienteNome} indice={i} />
                      <span className="quem">
                        <b>{o.clienteNome || 'sem nome'}</b>
                        <small><span className="ini-num">Nº {formatarOs(o.os)}</span>{o.resumoItens} · {o.ultimoEnvio ? `enviado ${dm(o.ultimoEnvio)}` : `criado ${dm(o.data)}`}</small>
                      </span>
                      <span className={`ini-dias${cfg && dias > cfg.diasParado * 2 ? ' forte' : ''}`}><Clock aria-hidden="true" />{dias} {dias === 1 ? 'dia' : 'dias'}</span>
                      <span className="v">{formatarReais(o.total)}</span>
                      <button type="button" className="btn mini ini-zap" onClick={(e) => { e.stopPropagation(); void chamarCliente(o) }}><MessageCircle /> Chamar</button>
                    </li>
                  )
                })}
              </ul>
            )}
        </section>
        <section className="cartao ini-cartao">
          <div className="ini-cab"><div><h3>Em produção</h3><span className="dica">do mais antigo para o mais novo</span></div></div>
          {carregado && producao.length === 0
            ? <div className="vazio">Nada em produção</div>
            : (
              <ul className="ini-lista prod">
                {producao.map((o) => {
                  const dias = o.aprovadoEm ? diasEntre(o.aprovadoEm, hoje) : null
                  return (
                    <li key={o.id} onClick={() => onAbrir(o.id)}>
                      <span className="ini-os">{formatarOs(o.os)}</span>
                      <span className="quem"><b>{o.clienteNome || 'sem nome'}</b><small>{o.resumoItens}</small></span>
                      {dias !== null
                        ? <span className={`ini-dias${cfg && dias >= cfg.diasParado ? '' : ' leve'}`}><Clock aria-hidden="true" />{haQuanto(dias)}</span>
                        : <span />}
                      <button type="button" className="btn mini ini-ent" onClick={(e) => { e.stopPropagation(); setEntregando(o) }}><Check /> Entregue</button>
                    </li>
                  )
                })}
              </ul>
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
