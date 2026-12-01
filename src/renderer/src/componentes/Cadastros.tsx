import type { ReactNode } from 'react'
import { Search } from 'lucide-react'

/** Topo das telas de cadastro: título + "· N ativos" + botões. */
export function TopoCadastro({ titulo, contagem, children }: { titulo: string; contagem: string; children?: ReactNode }): React.JSX.Element {
  return (
    <div className="topo">
      <h1>{titulo} <span className="cad-cont">· {contagem}</span></h1>
      <div className="acoes">{children}</div>
    </div>
  )
}

export function BuscaCadastro({ placeholder, rotulo, valor, onChange }: {
  placeholder: string; rotulo: string; valor: string; onChange: (v: string) => void
}): React.JSX.Element {
  return (
    <div className="busca-grande">
      <Search aria-hidden="true" />
      <input type="search" placeholder={placeholder} aria-label={rotulo} title="Ctrl+F" value={valor} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

export function FiltroChips({ opcoes, valor, onChange, rotulo }: {
  opcoes: { id: string; rotulo: string }[]; valor: string; onChange: (id: string) => void; rotulo: string
}): React.JSX.Element {
  return (
    <div className="filtros" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.id} type="button" className={`chip${valor === o.id ? ' on' : ''}`} aria-pressed={valor === o.id} onClick={() => onChange(o.id)}>{o.rotulo}</button>
      ))}
    </div>
  )
}

export function ChaveInativos({ ligado, onChange, rotulo = 'Mostrar inativos' }: {
  ligado: boolean; onChange: (v: boolean) => void; rotulo?: string
}): React.JSX.Element {
  return (
    <button type="button" role="switch" aria-checked={ligado} className={`chave cad-chave${ligado ? ' on' : ''}`} onClick={() => onChange(!ligado)}>
      <i aria-hidden="true" />{rotulo}
    </button>
  )
}

export const plural = (n: number, um: string, varios: string): string => `${n} ${n === 1 ? um : varios}`
