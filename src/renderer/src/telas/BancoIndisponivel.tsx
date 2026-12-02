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
  const tentarRef = useRef(tentarDeNovo)
  tentarRef.current = tentarDeNovo

  // contagem até a próxima tentativa; parada enquanto uma tentativa (ou a escolha de arquivo) está em andamento
  useEffect(() => {
    if (!alcance || ocupado) return
    const t = setInterval(() => setFaltam((s) => Math.max(0, s - 1)), 1000)
    return () => clearInterval(t)
  }, [alcance, ocupado])
  useEffect(() => { if (alcance && faltam === 0 && !trava.current) void tentarRef.current() }, [alcance, faltam])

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
            <li><span>Clique em <b>Tentar de novo</b>. O programa também tenta sozinho a cada {INTERVALO_TENTATIVA} segundos.</span></li>
          </ol>
        )}
        <div className="banco-acoes">
          <button type="button" className="btn prim" disabled={ocupado} onClick={() => void tentarDeNovo()}>Tentar de novo</button>
          <button type="button" className="btn" disabled={ocupado} onClick={() => void executar(() => window.sistema.escolherBanco())}>Escolher outro arquivo</button>
        </div>
        {alcance && (
          <div className="banco-tentando" role="status">
            <span className="giro" aria-hidden />
            {ocupado ? <span>tentando agora</span> : <span>tentando de novo em <b>{faltam}</b> s</span>}
          </div>
        )}
        <div className="banco-caminho">Arquivo: <code data-testid="caminho-banco">{caminho}</code></div>
      </section>
    </main>
  )
}
