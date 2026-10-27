import { useState } from 'react'
import { Calculator, FileText, Home, Layers, Package, Scissors, Settings, Tag, Truck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import logo from './assets/logo-jr.png'
import { AvisoProvider } from './aviso'
import Acabamentos from './telas/Acabamentos'
import Categorias from './telas/Categorias'
import Fornecedores from './telas/Fornecedores'
import Materiais from './telas/Materiais'
import Produtos from './telas/Produtos'
import Placeholder from './telas/Placeholder'
import Simulador from './telas/Simulador'

type Tela = 'inicio' | 'orcamentos' | 'clientes' | 'simulador' | 'produtos' | 'materiais' | 'acabamentos' | 'fornecedores' | 'categorias' | 'config'

const GRUPOS: { grupo: string | null; itens: { id: Tela; nome: string; icone: LucideIcon }[] }[] = [
  {
    grupo: null,
    itens: [
      { id: 'inicio', nome: 'Início', icone: Home },
      { id: 'orcamentos', nome: 'Orçamentos', icone: FileText },
      { id: 'clientes', nome: 'Clientes', icone: Users },
      { id: 'simulador', nome: 'Simulador de preço', icone: Calculator },
    ],
  },
  {
    grupo: 'Cadastros',
    itens: [
      { id: 'produtos', nome: 'Produtos', icone: Package },
      { id: 'materiais', nome: 'Materiais', icone: Layers },
      { id: 'acabamentos', nome: 'Acabamentos', icone: Scissors },
      { id: 'fornecedores', nome: 'Fornecedores', icone: Truck },
      { id: 'categorias', nome: 'Categorias', icone: Tag },
    ],
  },
  { grupo: 'Gestão', itens: [{ id: 'config', nome: 'Configurações', icone: Settings }] },
]

const NOMES = Object.fromEntries(GRUPOS.flatMap((g) => g.itens.map((i) => [i.id, i.nome]))) as Record<Tela, string>

function Conteudo({ tela }: { tela: Tela }): React.JSX.Element {
  switch (tela) {
    case 'simulador': return <Simulador />
    case 'produtos': return <Produtos />
    case 'materiais': return <Materiais />
    case 'acabamentos': return <Acabamentos />
    case 'fornecedores': return <Fornecedores />
    case 'categorias': return <Categorias />
    default: return <Placeholder titulo={NOMES[tela]} />
  }
}

function App(): React.JSX.Element {
  const [tela, setTela] = useState<Tela>('materiais')
  return (
    <AvisoProvider>
      <div className="app">
        <aside className="lateral">
          <div className="marca">
            <img src={logo} alt="JR Comunicação Visual" />
            <div className="faixa"><i className="c" /><i className="m" /><i className="y" /><i className="k" /></div>
          </div>
          <nav className="nav" aria-label="Menu principal">
            {GRUPOS.map((g) => (
              <div key={g.grupo ?? 'topo'} style={{ display: 'contents' }}>
                {g.grupo && <div className="grupo">{g.grupo}</div>}
                {g.itens.map(({ id, nome, icone: Ic }) => (
                  <button key={id} type="button" className={tela === id ? 'ativo' : ''} aria-current={tela === id ? 'page' : undefined} onClick={() => setTela(id)}>
                    <Ic aria-hidden /> {nome}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <main className="conteudo" key={tela}>
          <Conteudo tela={tela} />
        </main>
      </div>
    </AvisoProvider>
  )
}

export default App
