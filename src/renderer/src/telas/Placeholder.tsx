import { Topo } from '../ui'

export default function Placeholder({ titulo }: { titulo: string }): React.JSX.Element {
  return (
    <>
      <Topo titulo={titulo} />
      <div className="placeholder">
        <div><b>Disponível na próxima etapa</b>Esta tela ainda não foi construída.</div>
      </div>
    </>
  )
}
