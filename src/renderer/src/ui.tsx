import { useEffect, useId } from 'react'
import type { ReactNode } from 'react'
import {
  Briefcase, Box, Contact, Flag, Gift, Hammer, Image, Layers, Notebook, Package, PenTool, Palette, Printer,
  RectangleVertical, Ribbon, Ruler, Scissors, Shirt, Signpost, Square, Sticker, Store, Tag, Truck, Wrench,
  CircleHelp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** Ícones que a categoria pode usar; guarda-se o nome (kebab-case) no banco. */
export const ICONES: Record<string, LucideIcon> = {
  sticker: Sticker, flag: Flag, 'rectangle-vertical': RectangleVertical, ribbon: Ribbon, square: Square,
  signpost: Signpost, store: Store, printer: Printer, contact: Contact, notebook: Notebook, shirt: Shirt,
  gift: Gift, 'pen-tool': PenTool, wrench: Wrench, package: Package, box: Box, layers: Layers,
  scissors: Scissors, truck: Truck, palette: Palette, tag: Tag, image: Image, ruler: Ruler, hammer: Hammer,
  briefcase: Briefcase,
}

export function Icone({ nome }: { nome: string }): React.JSX.Element {
  const C = ICONES[nome] ?? CircleHelp
  return <C aria-hidden />
}

export function Topo({ titulo, children }: { titulo: string; children?: ReactNode }): React.JSX.Element {
  return (
    <div className="topo">
      <h1>{titulo}</h1>
      <div className="acoes">{children}</div>
    </div>
  )
}

export function Dialogo({ titulo, onFechar, children, rodape, estreito, sobre }: {
  titulo: string; onFechar: () => void; children: ReactNode; rodape?: ReactNode; estreito?: boolean; sobre?: boolean
}): React.JSX.Element {
  const id = useId()
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => { if (e.key === 'Escape') onFechar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onFechar])
  return (
    <div className={`veu${sobre ? ' sobre' : ''}`}>
      <div className={`modal${estreito ? ' estreito' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="cabm">
          <h2 id={id}>{titulo}</h2>
          <button type="button" className="fechar" aria-label="Fechar" onClick={onFechar}>×</button>
        </div>
        <div className="corpo">{children}</div>
        {rodape && <div className="rodm">{rodape}</div>}
      </div>
    </div>
  )
}

export function Confirmar({ titulo, texto, rotuloSim, onSim, onNao }: {
  titulo: string; texto: string; rotuloSim: string; onSim: () => void; onNao: () => void
}): React.JSX.Element {
  return (
    <Dialogo
      titulo={titulo} onFechar={onNao} estreito sobre
      rodape={<>
        <span className="espaco" />
        <button type="button" className="btn" onClick={onNao}>Cancelar</button>
        <button type="button" className="btn prim" onClick={onSim}>{rotuloSim}</button>
      </>}
    >
      <p style={{ margin: 0 }}>{texto}</p>
    </Dialogo>
  )
}

export function Selo({ children = 'estimado — conferir' }: { children?: ReactNode }): React.JSX.Element {
  return <span className="tag est">{children}</span>
}
