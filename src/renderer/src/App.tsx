import { useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, Calculator, FileText, Home, Layers, Menu, Package, PanelLeftClose, Plus, Scissors, Settings, Tag, Truck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import logo from './assets/logo-menu.png'
import logoEscuro from './assets/logo-menu-escuro.png'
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
import { lembrarMenu, menuRecolhido } from './menu'
import { usePilula } from './movimento'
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
  const { avisar } = useAviso()
  useEffect(() => window.sistema?.aoAvisoSistema?.((texto) => avisar('atencao', texto)), [avisar])
  return null
}

function App(): React.JSX.Element {
  const [tela, setTela] = useState<Tela>('inicio')
  const [editor, setEditor] = useState<Editor | null>(null)
  const [pendente, setPendente] = useState<(() => void) | null>(null)
  const [mais, setMais] = useState(false)
  const [recolhido, setRecolhido] = useState(menuRecolhido)
  const navRef = usePilula<HTMLElement>()
  const [dica, setDica] = useState<{ nome: string; x: number; y: number; vis: boolean } | null>(null)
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

  function alternarMenu(): void {
    esconderDica()
    setRecolhido((r) => { lembrarMenu(!r); return !r })
  }
  const esconderDica = (): void => setDica((d) => d && { ...d, vis: false }) // fica no lugar enquanto some
  /** Nome do item ao lado do ícone, só com o menu recolhido (mouse ou teclado). Fica fora do menu, para não ser cortado. */
  function mostrarDica(e: React.SyntheticEvent<HTMLElement>, nome: string): void {
    if (!recolhido) return
    const r = e.currentTarget.getBoundingClientRect()
    setDica({ nome, x: r.right + 10, y: r.top + r.height / 2 - 14, vis: true })
  }
  const comDica = (nome: string): React.HTMLAttributes<HTMLElement> => ({
    onMouseEnter: (e) => mostrarDica(e, nome), onFocus: (e) => mostrarDica(e, nome), onMouseLeave: () => esconderDica(), onBlur: () => esconderDica(),
  })

  // Ctrl+N: novo orçamento de qualquer tela (o aviso de alterações não salvas vale igual)
  // Ctrl+B: recolhe / expande o menu lateral
  // Ctrl+F: vai para a busca da tela; com uma janela aberta, só a busca dela (ex.: Adicionar produto)
  useEffect(() => {
    function tecla(e: KeyboardEvent): void {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        if (document.querySelector('[role="dialog"]')) return // janela aberta: não perde o que foi digitado
        e.preventDefault(); abrir(null)
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'b') {
        if (document.querySelector('[role="dialog"]')) return
        e.preventDefault(); alternarMenu()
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
      <div className={`app${recolhido ? ' recolhido' : ''}`}>
        <aside className="lateral">
          {/* logo recortado no desenho; recolhido, sobra só o "JR" (mesmo arquivo, outro recorte) */}
          <div className="marca">
            <img className="logo so-claro" src={logo} alt="JR Comunicação Visual" />
            <img className="logo so-escuro" src={logoEscuro} alt="JR Comunicação Visual" />
            <img className="jr so-claro" src={logo} alt="" />
            <img className="jr so-escuro" src={logoEscuro} alt="" />
          </div>
          <nav ref={navRef} className="nav" aria-label="Menu principal">
            {GRUPOS.map((g) => (
              <div key={g.grupo ?? 'topo'} style={{ display: 'contents' }}>
                {g.grupo && <div className="grupo"><span>{g.grupo}</span></div>}
                {g.itens.map(({ id, nome, icone: Ic }) => (
                  <button key={id} type="button" className={ativa === id ? 'ativo' : ''} aria-current={ativa === id ? 'page' : undefined} onClick={() => ir(id)} {...comDica(nome)}>
                    <Ic aria-hidden /><span className="rot">{nome}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="pe">
            <button type="button" className="alternar" aria-expanded={!recolhido} title={`${recolhido ? 'Expandir' : 'Recolher'} menu (Ctrl+B)`}
              onClick={alternarMenu} {...comDica(recolhido ? 'Expandir menu' : 'Recolher menu')}>
              <PanelLeftClose aria-hidden /><span className="rot">{recolhido ? 'Expandir menu' : 'Recolher menu'}</span><kbd className="rot" aria-hidden>Ctrl+B</kbd>
            </button>
          </div>
        </aside>
        <main className="conteudo" key={editor ? `orc-${editor.k}` : tela}>
          {editor
            ? <Orcamento id={editor.id} copiaVencida={editor.copiaVencida} clienteInicial={editor.cliente} onSujo={aoMudarSujo} />
            : <Conteudo tela={tela} onNovo={() => abrir(null)} onNovoDe={(cliente) => abrir(null, { cliente })} onAbrir={abrir} onSujo={aoMudarSujo} />}
        </main>
      </div>
      {dica && <div className={`dica-menu${dica.vis ? ' vis' : ''}`} aria-hidden style={{ '--x': `${dica.x}px`, '--y': `${dica.y}px` } as React.CSSProperties}>{dica.nome}</div>}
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
