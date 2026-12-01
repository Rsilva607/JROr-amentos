import type { CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { iniciais } from '../../../shared/visual'

const COR = {
  c: { cor: 'var(--c)', suave: 'var(--c-suave)' },
  m: { cor: 'var(--m)', suave: 'var(--m-suave)' },
  y: { cor: 'var(--y)', suave: 'var(--y-suave)' },
  lucro: { cor: 'var(--lucro)', suave: 'var(--lucro-suave)' }
}

export function CartaoNumero(props: {
  cor: 'c' | 'm' | 'y' | 'lucro'
  icone: LucideIcon
  rotulo: string
  valor: ReactNode
  lado?: ReactNode
  rodape?: ReactNode
  progresso?: number
  destaque?: 'lucro' | 'alerta'
}) {
  const { cor, suave } = COR[props.cor]
  const Icone = props.icone
  return (
    <div className={`cartao-num cor-${props.cor}`} style={{ '--cor': cor, '--cor-suave': suave } as CSSProperties}>
      <div className="lin1"><span className="ico"><Icone aria-hidden="true" /></span><span className="lbl">{props.rotulo}</span></div>
      <div className="rod"><span className={`valor${props.destaque ? ` ${props.destaque}` : ''}`}>{props.valor}</span>{props.lado}</div>
      {props.progresso !== undefined && <Progresso pct={props.progresso} cor={cor} />}
      {props.rodape && <div className="rod">{props.rodape}</div>}
    </div>
  )
}

export function Variacao({ pct, neutro }: { pct: number | null; neutro?: boolean }) {
  if (pct === null) return <span className="variacao neutro">—</span>
  const classe = neutro ? 'neutro' : pct >= 0 ? 'sobe' : 'desce'
  return <span className={`variacao ${classe}`}>{`${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}%`}</span>
}

const FUNDOS_AVATAR = ['var(--c-suave)', 'var(--m-suave)', 'var(--y-suave)', 'var(--lucro-suave)', 'var(--sup)']

export function Avatar({ nome, indice, tamanho }: { nome: string; indice: number; tamanho?: number }) {
  const estilo: Record<string, string | number> = { '--av': FUNDOS_AVATAR[((indice % 5) + 5) % 5] }
  if (tamanho) {
    estilo.width = tamanho
    estilo.height = tamanho
    estilo.fontSize = Math.round(tamanho * 0.35)
  }
  return <span className="avatar" style={estilo as CSSProperties} aria-hidden="true">{iniciais(nome)}</span>
}

export function BarraDivisao({ partes, legenda }: { partes: { rotulo: string; valor: number; cor: string }[]; legenda?: boolean }) {
  const total = partes.reduce((s, p) => s + p.valor, 0)
  if (total <= 0) return null
  return (
    <>
      <div className="divisao">
        {partes.filter(p => p.valor > 0).map((p, i) => <i key={i} title={p.rotulo} style={{ width: `${(p.valor / total) * 100}%`, background: p.cor }} />)}
      </div>
      {legenda && (
        <div className="divisao-legenda">
          {partes.map((p, i) => <span key={i}><i style={{ background: p.cor }} />{p.rotulo}</span>)}
        </div>
      )}
    </>
  )
}

export function Progresso({ pct, cor }: { pct: number; cor?: string }) {
  const largura = Math.max(0, Math.min(100, pct))
  return <div className="progresso"><i style={{ width: `${largura}%`, background: cor ?? 'var(--texto)' }} /></div>
}

export function MiniGrafico({ valores, cor }: { valores: number[]; cor: string }) {
  if (valores.length < 2) return null
  const w = 84, h = 26, mn = Math.min(...valores), mx = Math.max(...valores)
  const pts = valores.map((v, i) => [i * (w - 4) / (valores.length - 1) + 2, h - 3 - (v - mn) / (mx - mn || 1) * (h - 6)])
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
  const u = pts[pts.length - 1]
  return (
    <svg className="mini-grafico" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path d={`${d} L${w - 2},${h} L2,${h} Z`} style={{ fill: cor, opacity: 0.12, stroke: 'none' }} />
      <path d={d} style={{ stroke: cor, fill: 'none' }} strokeWidth="1.8" />
      <circle cx={u[0]} cy={u[1]} r="2.6" style={{ fill: cor, stroke: 'none' }} />
    </svg>
  )
}
