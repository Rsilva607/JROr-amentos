import { useCallback, useRef, useState } from 'react'
import { Calculator, FileText, Home, Layers, Package, Plus, Scissors, Settings, Tag, Truck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import logo from './assets/logo-jr.png'
import { AvisoProvider } from './aviso'
import Acabamentos from './telas/Acabamentos'
import Categorias from './telas/Categorias'
import Fornecedores from './telas/Fornecedores'
import Materiais from './telas/Materiais'
import Orcamento from './telas/Orcamento'
import Orcamentos from './telas/Orcamentos'
import type { OpcoesAbrir } from './telas/Orcamentos'
import Produtos from './telas/Produtos'
import Placeholder from './telas/Placeholder'
import Simulador from './telas/Simulador'
import { Confirmar, Topo } from './ui'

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

interface Editor { id: number | null; k: number; copiaVencida?: boolean }

function Inicio({ onNovo }: { onNovo: () => void }): React.JSX.Element {
  return (
    <>
      <Topo titulo="Início">
        <button type="button" className="btn prim" onClick={onNovo}><Plus /> Novo orçamento</button>
      </Topo>
      <div className="placeholder"><div><b>Comece por aqui</b>Clique em Novo orçamento para montar um orçamento.</div></div>
    </>
  )
}

function Conteudo({ tela, onNovo, onAbrir }: { tela: Tela; onNovo: () => void; onAbrir: (id: number, opcoes?: OpcoesAbrir) => void }): React.JSX.Element {
  switch (tela) {
    case 'inicio': return <Inicio onNovo={onNovo} />
    case 'orcamentos': return <Orcamentos onNovo={onNovo} onAbrir={onAbrir} />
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
  const [tela, setTela] = useState<Tela>('orcamentos')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [pendente, setPendente] = useState<(() => void) | null>(null)
  const sujo = useRef(false)
  const contador = useRef(0)
  const aoMudarSujo = useCallback((v: boolean) => { sujo.current = v }, [])

  /** Executa a navegação; com orçamento aberto e alterações não salvas, pede confirmação antes. */
  function sair(acao: () => void): void {
    if (editor && sujo.current) setPendente(() => acao)
    else acao()
  }
  function ir(destino: Tela): void {
    sair(() => { sujo.current = false; setEditor(null); setTela(destino) })
  }
  function abrir(id: number | null, opcoes?: OpcoesAbrir): void {
    sair(() => { sujo.current = false; contador.current += 1; setTela('orcamentos'); setEditor({ id, k: contador.current, copiaVencida: opcoes?.copiaVencida }) })
  }

  const ativa: Tela = editor ? 'orcamentos' : tela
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
                  <button key={id} type="button" className={ativa === id ? 'ativo' : ''} aria-current={ativa === id ? 'page' : undefined} onClick={() => ir(id)}>
                    <Ic aria-hidden /> {nome}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <main className="conteudo" key={editor ? `orc-${editor.k}` : tela}>
          {editor
            ? <Orcamento id={editor.id} copiaVencida={editor.copiaVencida} onSujo={aoMudarSujo} />
            : <Conteudo tela={tela} onNovo={() => abrir(null)} onAbrir={abrir} />}
        </main>
      </div>
      {pendente && (
        <Confirmar titulo="Sair sem salvar?" texto="Este orçamento tem alterações que ainda não foram salvas. Se sair agora, elas serão perdidas."
          rotuloSim="Sair sem salvar" onNao={() => setPendente(null)} onSim={() => { const a = pendente; setPendente(null); a() }} />
      )}
    </AvisoProvider>
  )
}

export default App
