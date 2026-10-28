import { useRef, useState } from 'react'
import { DatabaseZap } from 'lucide-react'
import type { Resposta } from '@shared/api'
import { useAviso } from '../aviso'

/** Tela cheia quando o banco não abre: nada do programa funciona sem ele, então só oferece as saídas. */
export default function BancoIndisponivel({ caminho, mensagem }: { caminho: string; mensagem: string }): React.JSX.Element {
  const { tentar } = useAviso()
  const [ocupado, setOcupado] = useState(false)
  const trava = useRef(false)

  async function executar(acao: () => Promise<Resposta<unknown>>): Promise<void> {
    if (trava.current) return
    trava.current = true
    setOcupado(true)
    try { await tentar(acao()) } finally { trava.current = false; setOcupado(false) }
  }

  return (
    <main className="banco-indisp" aria-labelledby="banco-titulo">
      <section className="cartao banco-caixa">
        <div className="banco-icone" aria-hidden><DatabaseZap /></div>
        <h1 id="banco-titulo">Banco de dados indisponível</h1>
        <p className="banco-msg">{mensagem}</p>
        <div className="banco-caminho">
          <span className="lbl">Arquivo</span>
          <code data-testid="caminho-banco">{caminho}</code>
        </div>
        <div className="banco-acoes">
          <button type="button" className="btn prim" disabled={ocupado} onClick={() => void executar(() => window.sistema.tentarDeNovo())}>Tentar de novo</button>
          <button type="button" className="btn" disabled={ocupado} onClick={() => void executar(() => window.sistema.escolherBanco())}>Escolher outro arquivo…</button>
        </div>
      </section>
    </main>
  )
}
