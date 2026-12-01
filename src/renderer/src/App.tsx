import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, Calculator, FileText, Home, Layers, Menu, Package, Plus, Scissors, Settings, Tag, Truck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import logo from './assets/logo-jr.png'
import logoEscuro from './assets/logo-jr-escuro.png'
import { AvisoProvider, useAviso } from './aviso'
import Acabamentos from './telas/Acabamentos'
import Categorias from './telas/Categorias'
import Clientes from './telas/Clientes'
import Configuracoes from './telas/Configuracoes'
import Fornecedores from './telas/Fornecedores'
import Inicio from './telas/Inicio'
import Materiais from './telas/Materiais'
import Orcamento from './telas/Orcamento'
import Orcamentos from './telas/Orcamentos'
import { focarBusca } from './comum'
import type { OpcoesAbrir } from './comum'
import Produtos from './telas/Produtos'
import Relatorios from './telas/Relatorios'
import Simulador from './telas/Simulador'
import { Confirmar } from './ui'
import type { Cliente } from '@shared/orcamento'

type Tela = 'inicio' | 'orcamentos' | 'clientes' | 'simulador' | 'produtos' | 'materiais' | 'acabamentos' | 'fornecedores' | 'categorias' | 'relatorios' | 'config'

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
  { grupo: 'Gestão', itens: [{ id: 'relatorios', nome: 'Relatórios', icone: BarChart3 }, { id: 'config', nome: 'Configurações', icone: Settings }] },
]

interface Editor { id: number | null; k: number; copiaVencida?: boolean; cliente?: Cliente }

function Conteudo({ tela, onNovo, onNovoDe, onAbrir, onSujo }: { tela: Tela; onNovo: () => void; onNovoDe: (cliente: Cliente) => void; onAbrir: (id: number, opcoes?: OpcoesAbrir) => void; onSujo: (sujo: boolean) => void }): React.JSX.Element {
  switch (tela) {
    case 'inicio': return <Inicio onNovo={onNovo} onAbrir={onAbrir} />
    case 'orcamentos': return <Orcamentos onNovo={onNovo} onAbrir={onAbrir} />
    case 'clientes': return <Clientes onAbrir={onAbrir} onNovoOrcamento={onNovoDe} />
    case 'simulador': return <Simulador />
    case 'produtos': return <Produtos />
    case 'materiais': return <Materiais />
    case 'acabamentos': return <Acabamentos />
    case 'fornecedores': return <Fornecedores />
    case 'categorias': return <Categorias />
    case 'relatorios': return <Relatorios onAbrir={onAbrir} />
    default: return <Configuracoes onSujo={onSujo} />
  }
}

/** Mostra os avisos que o processo principal manda (ex.: backup automático que falhou). */
function AvisosDoSistema(): null {
  const { informar } = useAviso()
  useEffect(() => window.sistema?.aoAvisoSistema?.(informar), [informar])
  return null
}

function App(): React.JSX.Element {
  const [tela, setTela] = useState<Tela>('inicio')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [pendente, setPendente] = useState<(() => void) | null>(null)
  const [mais, setMais] = useState(false)
  const sujo = useRef(false)
  const contador = useRef(0)
  const aoMudarSujo = useCallback((v: boolean) => { sujo.current = v }, [])

  /** Executa a navegação; com orçamento ou configurações com alterações não salvas, pede confirmação antes. */
  function sair(acao: () => void): void {
    if (sujo.current) setPendente(() => acao)
    else acao()
  }
  function ir(destino: Tela): void {
    sair(() => { sujo.current = false; setEditor(null); setTela(destino) })
  }
  function abrir(id: number | null, opcoes?: OpcoesAbrir): void {
    sair(() => { sujo.current = false; contador.current += 1; setTela('orcamentos'); setEditor({ id, k: contador.current, copiaVencida: opcoes?.copiaVencida, cliente: opcoes?.cliente }) })
  }

  // Ctrl+N: novo orçamento de qualquer tela (o aviso de alterações não salvas vale igual)
  // Ctrl+F: vai para a busca da tela; com uma janela aberta, só a busca dela (ex.: Adicionar produto)
  useEffect(() => {
    function tecla(e: KeyboardEvent): void {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        if (document.querySelector('[role="dialog"]')) return // janela aberta: não perde o que foi digitado
        e.preventDefault(); abrir(null)
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault(); focarBusca()
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  const ativa: Tela = editor ? 'orcamentos' : tela
  const ABAS_CEL: Tela[] = ['inicio', 'orcamentos', 'clientes']
  const item = (id: Tela): { nome: string; icone: LucideIcon } => GRUPOS.flatMap((g) => g.itens).find((i) => i.id === id)!
  return (
    <AvisoProvider>
      <AvisosDoSistema />
      <div className="app">
        <aside className="lateral">
          <div className="marca">
            <img className="so-claro" src={logo} alt="JR Comunicação Visual" />
            <img className="so-escuro" src={logoEscuro} alt="" />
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
            ? <Orcamento id={editor.id} copiaVencida={editor.copiaVencida} clienteInicial={editor.cliente} onSujo={aoMudarSujo} />
            : <Conteudo tela={tela} onNovo={() => abrir(null)} onNovoDe={(cliente) => abrir(null, { cliente })} onAbrir={abrir} onSujo={aoMudarSujo} />}
        </main>
      </div>
      {/* Celular: barra de abas embaixo no lugar do menu lateral (o CSS só mostra em tela estreita) */}
      <nav className="cel-abas" aria-label="Menu">
        {ABAS_CEL.slice(0, 2).map((id) => { const { nome, icone: Ic } = item(id); return <button key={id} type="button" className={ativa === id && !mais ? 'ativo' : ''} onClick={() => { setMais(false); ir(id) }}><Ic aria-hidden />{nome}</button> })}
        <button type="button" className="novo" onClick={() => { setMais(false); abrir(null) }}><span className="cel-mais"><Plus aria-hidden /></span>Novo</button>
        {(() => { const { nome, icone: Ic } = item('clientes'); return <button type="button" className={ativa === 'clientes' && !mais ? 'ativo' : ''} onClick={() => { setMais(false); ir('clientes') }}><Ic aria-hidden />{nome}</button> })()}
        <button type="button" className={mais || !ABAS_CEL.includes(ativa) ? 'ativo' : ''} aria-expanded={mais} onClick={() => setMais(!mais)}><Menu aria-hidden />Mais</button>
      </nav>
      {mais && (
        <>
          <div className="cel-folha-fundo" onClick={() => setMais(false)} />
          <div className="cel-folha" role="dialog" aria-label="Mais telas">
            <div className="alca" />
            {GRUPOS.map((g) => (
              <div key={g.grupo ?? 'topo'} style={{ display: 'contents' }}>
                {g.grupo && <div className="grupo">{g.grupo}</div>}
                {g.itens.filter((i) => !ABAS_CEL.includes(i.id)).map(({ id, nome, icone: Ic }) => (
                  <button key={id} type="button" className={ativa === id ? 'ativo' : ''} onClick={() => { setMais(false); ir(id) }}><Ic aria-hidden />{nome}</button>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
      {pendente && (
        <Confirmar titulo="Sair sem salvar?" texto={`${editor ? 'Este orçamento tem' : 'Estas configurações têm'} alterações que ainda não foram salvas. Se sair agora, elas serão perdidas.`}
          rotuloSim="Sair sem salvar" onNao={() => setPendente(null)} onSim={() => { const a = pendente; setPendente(null); a() }} />
      )}
    </AvisoProvider>
  )
}

export default App
