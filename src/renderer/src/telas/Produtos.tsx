import { useEffect, useMemo, useState } from 'react'
import { Copy, ListFilter, Package, Pencil, Plus, Tag, TriangleAlert } from 'lucide-react'
import { formatarNumero, normalizarBusca } from '@shared/dinheiro'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { BuscaCadastro, ChaveInativos, FiltroChips, TopoCadastro, plural } from '../componentes/Cadastros'
import { ICONES, Selo } from '../ui'
import { useLista } from '../useLista'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'
import { PRODUTO_VAZIO, ProdutoEditor } from './ProdutoEditor'

interface Cat { id: number; nome: string; icone: string; ativo: boolean }

export default function Produtos(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, carregando, recarregar } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: acabamentos } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const { lista: cats } = useLista<Cat>(() => window.api.listarCategorias())
  const [config, setConfig] = useState<Config>({ valorMinimo: 0, passoArredondamento: 1 })
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [soEstimados, setSoEstimados] = useState(false)
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  useEffect(() => { void chamar(window.api.lerConfig()).then((c) => { if (c) setConfig(c) }) }, [chamar])

  const categorias = useMemo(() => cats.filter((c) => c.ativo).map((c) => c.nome), [cats])
  const iconeDe = (categoria: string) => ICONES[cats.find((c) => c.nome === categoria)?.icone ?? ''] ?? Tag
  const q = normalizarBusca(busca)
  const noEscopo = lista.filter((p) => mostrarInativos || p.ativo)
  const estimados = noEscopo.filter((p) => p.estimado).length
  const visiveis = noEscopo.filter((p) =>
    (categoria === '' || p.categoria === categoria) && (!soEstimados || p.estimado) && normalizarBusca(p.nome).includes(q))
  const editando = editId === null ? null : editId === 0 ? PRODUTO_VAZIO : lista.find((p) => p.id === editId) ?? null

  async function favoritar(id: number): Promise<void> {
    if (await tentar(window.api.alternarFavorito(id))) await recarregar()
  }
  async function duplicar(id: number): Promise<void> {
    const novo = await chamar(window.api.duplicarProduto(id))
    if (novo === undefined) return
    await recarregar()
    setEditId(novo)
  }
  async function aoSalvar(): Promise<void> {
    setEditId(null)
    await recarregar()
  }

  return (
    <>
      <TopoCadastro titulo="Produtos" contagem={plural(lista.filter((p) => p.ativo).length, 'ativo', 'ativos')}>
        <button type="button" className="btn prim" onClick={() => setEditId(0)}><Plus /> Novo produto</button>
      </TopoCadastro>
      <section className="cartao">
        <div className="barra cad-barra">
          <BuscaCadastro placeholder="Buscar produto" rotulo="Buscar produto" valor={busca} onChange={setBusca} />
          <FiltroChips opcoes={[{ id: '', rotulo: 'Todos' }, ...categorias.map((c) => ({ id: c, rotulo: c }))]} valor={categoria} onChange={setCategoria} rotulo="Filtrar por categoria" />
          <div className="cad-dir">
            {(estimados > 0 || soEstimados) && (
              <button type="button" className={`chip cad-est${soEstimados ? ' on' : ''}`} aria-pressed={soEstimados} onClick={() => setSoEstimados(!soEstimados)}>
                <TriangleAlert aria-hidden="true" />{plural(estimados, 'estimado', 'estimados')}
              </button>
            )}
            <ChaveInativos ligado={mostrarInativos} onChange={setMostrarInativos} />
          </div>
        </div>
        <table className="cad-tab">
          <thead><tr><th style={{ width: 36 }} /><th>Produto</th><th>Categoria</th><th>Origem</th><th>Lucro</th><th /></tr></thead>
          <tbody>
            {visiveis.map((p) => {
              const Ic = iconeDe(p.categoria)
              return (
                <tr key={p.id} className={`clic${p.ativo ? '' : ' inativo'}`} onClick={() => setEditId(p.id)}>
                  <td className="estrela">
                    <button type="button" aria-pressed={p.favorito} aria-label={p.favorito ? `Tirar ${p.nome} dos favoritos` : `Favoritar ${p.nome}`}
                      onClick={(e) => { e.stopPropagation(); void favoritar(p.id) }}>{p.favorito ? '★' : '☆'}</button>
                  </td>
                  <td>
                    <span className="cad-nome">
                      <span className="ic-cel"><Ic aria-hidden="true" /></span>
                      <b>{p.nome}</b>{p.estimado && <Selo />}{!p.ativo && <span className="tag">inativo</span>}
                    </span>
                  </td>
                  <td className="cad-fraco">{p.categoria}</td>
                  <td><span className={`cad-origem ${p.origem}`}>{p.origem === 'propria' ? 'Própria' : 'Terceirizado'}</span></td>
                  <td>
                    <span className="cad-mo">
                      <span className="tr"><i style={{ width: `${(Math.min(p.maoDeObraPct, 150) / 150) * 100}%` }} /></span>
                      {formatarNumero(p.maoDeObraPct, 1).replace(/,0$/, '')}%
                    </span>
                  </td>
                  <td className="cad-acoes">
                    <button type="button" className="icone" aria-label="Duplicar" title={`Duplicar ${p.nome}`}
                      onClick={(e) => { e.stopPropagation(); void duplicar(p.id) }}><Copy /></button>
                    <button type="button" className="icone" aria-label="Editar" title={`Editar ${p.nome}`}
                      onClick={(e) => { e.stopPropagation(); setEditId(p.id) }}><Pencil /></button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {carregando && <Carregando />}
        {!carregando && visiveis.length === 0 && (
          busca.trim() !== ''
            ? <NadaEncontrado termo={busca} onLimpar={() => setBusca('')}><button type="button" className="btn" onClick={() => setEditId(0)}><Plus /> Cadastrar produto</button></NadaEncontrado>
            : lista.length === 0
              ? <Vazio icone={Package} titulo="Nenhum produto cadastrado" texto="Cadastre os produtos que a loja vende para usar nos orçamentos."><button type="button" className="btn prim" onClick={() => setEditId(0)}><Plus /> Cadastrar produto</button></Vazio>
              : <Vazio pequeno icone={ListFilter} titulo="Nada com estes filtros" texto="Troque o filtro para ver outros produtos." />
        )}
        <div className="cad-rod"><span>★ favoritos aparecem primeiro ao montar o orçamento</span><span>clique na linha para editar</span></div>
      </section>

      {editando && (
        <ProdutoEditor
          key={editando.id}
          produto={editando}
          categorias={categorias}
          materiais={materiais}
          acabamentos={acabamentos}
          produtos={lista}
          config={config}
          aoSalvar={aoSalvar}
          aoFechar={() => setEditId(null)}
        />
      )}
    </>
  )
}
