import { useEffect, useRef, useState } from 'react'
import { DatabaseZap } from 'lucide-react'
import type { EstadoBanco, Resposta } from '@shared/api'
import { traduzirErro } from '@shared/erros'
import { useAviso } from '../aviso'

type Motivo = Extract<EstadoBanco, { aberto: false }>['motivo']

/** Segundos entre as tentativas automáticas. */
export const INTERVALO_TENTATIVA = 10

/** O banco não respondeu (computador desligado, fora da rede, ocupado): tentar de novo pode resolver sozinho. */
export function semAlcance(motivo: Motivo | undefined, mensagem: string): boolean {
  if (motivo !== undefined) return motivo === 'inacessivel'
  const { titulo } = traduzirErro(mensagem, { leitura: true })
  return titulo === 'Não consegui chegar ao banco de dados' || titulo === 'O banco está ocupado agora'
}

/**
 * Tela cheia quando o banco não abre: nada do programa funciona sem ele, então só oferece as saídas. Quando o banco
 * só não está ao alcance, mostra o que conferir e tenta de novo sozinho a cada 10 s (uma tentativa por vez).
 */
export default function BancoIndisponivel({ caminho, mensagem, motivo }: { caminho: string; mensagem: string; motivo?: Motivo }): React.JSX.Element {
  const { tentar } = useAviso()
  const [ocupado, setOcupado] = useState(false)
  const trava = useRef(false)
  const alcance = semAlcance(motivo, mensagem)
  const [faltam, setFaltam] = useState(INTERVALO_TENTATIVA)

  async function executar(acao: () => Promise<Resposta<unknown>>): Promise<void> {
    if (trava.current) return
    trava.current = true
    setOcupado(true)
    try { await tentar(acao()) } finally { trava.current = false; setOcupado(false); setFaltam(INTERVALO_TENTATIVA) }
  }
  const tentarDeNovo = (): Promise<void> => executar(() => window.sistema.tentarDeNovo())

  // Sozinho, só confere se o arquivo voltou a responder e reabre quando ele volta. Reabrir sem isso fecharia e abriria
  // a janela a cada 10 s; e se o arquivo já respondia (ex.: banco ocupado), reabrir não resolve: fica no botão.
  // (a conferência não trava os botões: clicar em "Tentar de novo" no meio dela vale)
  const sumiu = useRef<boolean | null>(null)
  const conferindoRef = useRef(false)
  const [conferindo, setConferindo] = useState(false)
  async function conferir(): Promise<void> {
    if (conferindoRef.current || trava.current) return
    conferindoRef.current = true
    setConferindo(true)
    let reabrir = false
    try {
      const r = await window.sistema.bancoAlcancavel()
      const responde = r.ok && r.valor
      reabrir = responde && sumiu.current === true
      sumiu.current = !responde
    } catch { sumiu.current = true } finally { conferindoRef.current = false; setConferindo(false); setFaltam(INTERVALO_TENTATIVA) }
    if (reabrir) await tentarDeNovo()
  }
  const conferirRef = useRef(conferir)
  conferirRef.current = conferir
  useEffect(() => { if (alcance) void conferirRef.current() }, [alcance])   // ponto de partida: o arquivo responde agora?

  // contagem até a próxima tentativa; parada enquanto uma tentativa (ou a escolha de arquivo) está em andamento
  useEffect(() => {
    if (!alcance || ocupado || conferindo) return
    const t = setInterval(() => setFaltam((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [alcance, ocupado, conferindo])
  useEffect(() => { if (alcance && faltam === 0) void conferirRef.current() }, [alcance, faltam])

  return (
    <main className="banco-indisp" aria-labelledby="banco-titulo">
      <section className="cartao banco-caixa">
        <div className="banco-topo">
          <span className="banco-icone" aria-hidden><DatabaseZap /></span>
          <div>
            <h1 id="banco-titulo">Não consegui abrir o banco de dados</h1>
            <p className="banco-msg">{alcance ? 'Os orçamentos estão guardados, só não dá para chegar até eles agora.' : mensagem}</p>
          </div>
        </div>
        {alcance && (
          <ol className="banco-passos">
            <li><span>Veja se o <b>computador onde fica o banco</b> está ligado.</span></li>
            <li><span>Veja se este computador está <b>na mesma rede da loja</b> (Wi-Fi ou cabo).</span></li>
            <li><span>Clique em <b>Tentar de novo</b>. O programa também confere sozinho a cada {INTERVALO_TENTATIVA} segundos e abre assim que o banco responder.</span></li>
          </ol>
        )}
        <div className="banco-acoes">
          <button type="button" className="btn prim" disabled={ocupado} onClick={() => void tentarDeNovo()}>Tentar de novo</button>
          <button type="button" className="btn" disabled={ocupado} onClick={() => void executar(() => window.sistema.escolherBanco())}>Escolher outro arquivo</button>
        </div>
        {alcance && (
          <div className="banco-tentando" role="status">
            <span className="giro" aria-hidden />
            {ocupado || conferindo ? <span>conferindo agora</span> : <span>conferindo de novo em <b>{faltam}</b> s</span>}
          </div>
        )}
        <div className="banco-caminho">Arquivo: <code data-testid="caminho-banco">{caminho}</code></div>
      </section>
    </main>
  )
}
