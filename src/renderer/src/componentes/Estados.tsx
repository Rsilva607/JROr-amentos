import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { SearchX } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/* Tela vazia e carregamento (protótipo .superpowers/prototipo/movimento/prototipo-estados.html). */

/**
 * Tela vazia: ícone num círculo suave, título, uma linha de explicação e o próximo passo (botões em `children`).
 * `pequeno`: para quadros dentro de uma tela (ícone ao lado do texto). `tintas`: os pingos CMYK (só no "Nenhum orçamento ainda").
 */
export function Vazio({ icone: Icone, titulo, texto, pequeno, tintas, children }: {
  icone: LucideIcon; titulo: string; texto?: string; pequeno?: boolean; tintas?: boolean; children?: ReactNode
}): React.JSX.Element {
  const desenho = (
    <div className="desenho" aria-hidden>
      <span className="fundo" /><Icone />
      {tintas && <span className="tintas"><i className="c" /><i className="m" /><i className="y" /></span>}
    </div>
  )
  if (pequeno) {
    return <div className="estado-vazio pequeno">{desenho}<div><h3>{titulo}</h3>{texto && <p>{texto}</p>}</div></div>
  }
  return (
    <div className="estado-vazio">
      {desenho}
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {children && <div className="acoes-vazio">{children}</div>}
    </div>
  )
}

/** Busca que não achou nada: diz o que foi buscado e oferece limpar (e cadastrar, quando a tela tem essa ação). */
export function NadaEncontrado({ termo, onLimpar, children }: { termo: string; onLimpar: () => void; children?: ReactNode }): React.JSX.Element {
  return (
    <Vazio icone={SearchX} titulo={`Nada encontrado para “${termo.trim()}”`} texto="Confira se está escrito certo ou tente só uma palavra.">
      <button type="button" className="btn" onClick={onLimpar}>Limpar busca</button>
      {children}
    </Vazio>
  )
}

/** Tempo (ms) que a carga pode levar sem mostrar nada (não pisca à toa) e a partir de quando avisa que está lento. */
export const ESPERA = { mostrar: 300, lento: 4000 }

/**
 * Esqueleto da lista que vai chegar, com brilho leve e uma linha ciano correndo no alto. Só aparece se a carga
 * passar de 0,3 s; depois de 4 s avisa que o banco na rede está lento.
 */
export function Carregando({ linhas = 4 }: { linhas?: number }): React.JSX.Element {
  const [fase, setFase] = useState(0)
  useEffect(() => {
    const a = setTimeout(() => setFase(1), ESPERA.mostrar)
    const b = setTimeout(() => setFase(2), ESPERA.lento)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  if (fase === 0) return <div className="carregando" aria-busy="true" />
  return (
    <div className="carregando" aria-busy="true" aria-label="Carregando">
      <div className="barra-topo" aria-hidden><i /></div>
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="esq-linha" aria-hidden>
          <span className="esq" style={{ width: 38, height: 20 }} />
          <span className="esq-meio">
            <span className="esq" style={{ width: `${[62, 78, 54, 46][i % 4]}%`, height: 12 }} />
            <span className="esq" style={{ width: `${[30, 22, 36, 26][i % 4]}%`, height: 10 }} />
          </span>
          <span className="esq" style={{ width: 70, height: 12 }} />
        </div>
      ))}
      {fase === 2 && <div className="demorando" role="status"><span className="giro" aria-hidden />Ainda carregando. O banco na rede está mais lento que o normal.</div>}
    </div>
  )
}
