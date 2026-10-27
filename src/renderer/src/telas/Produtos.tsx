import { useEffect, useMemo, useState } from 'react'
import { Copy, Plus } from 'lucide-react'
import { formatarNumero, normalizarBusca } from '@shared/dinheiro'
import type { Acabamento, Config, Material, Produto } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { Selo, Topo } from '../ui'
import { useLista } from '../useLista'
import { PRODUTO_VAZIO, ProdutoEditor } from './ProdutoEditor'

interface Cat { id: number; nome: string; ativo: boolean }

export default function Produtos(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, carregando, recarregar } = useLista<Produto>(() => window.api.listarProdutos())
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: acabamentos } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const { lista: cats } = useLista<Cat>(() => window.api.listarCategorias())
  const [config, setConfig] = useState<Config>({ valorMinimo: 0, passoArredondamento: 1 })
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)

  useEffect(() => { void chamar(window.api.lerConfig()).then((c) => { if (c) setConfig(c) }) }, [chamar])

  const categorias = useMemo(() => cats.filter((c) => c.ativo).map((c) => c.nome), [cats])
  const q = normalizarBusca(busca)
  const visiveis = lista.filter((p) =>
    (mostrarInativos || p.ativo) && (categoria === '' || p.categoria === categoria) && normalizarBusca(p.nome).includes(q))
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
      <Topo titulo="Produtos">
        <button type="button" className="btn prim" onClick={() => setEditId(0)}><Plus /> Novo produto</button>
      </Topo>
      <section className="cartao">
        <div className="barra">
          <input type="search" className="busca" placeholder="Buscar produto…" aria-label="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select aria-label="Filtrar por categoria" style={{ width: 220 }} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="chk"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos</label>
        </div>
        <table>
          <thead><tr><th style={{ width: 40 }} /><th>Produto</th><th>Categoria</th><th>Origem</th><th className="n">Mão de obra</th><th /></tr></thead>
          <tbody>
            {visiveis.map((p) => (
              <tr key={p.id} className={`clic${p.ativo ? '' : ' inativo'}`} onClick={() => setEditId(p.id)}>
                <td className="estrela">
                  <button type="button" aria-pressed={p.favorito} aria-label={p.favorito ? `Tirar ${p.nome} dos favoritos` : `Favoritar ${p.nome}`}
                    onClick={(e) => { e.stopPropagation(); void favoritar(p.id) }}>{p.favorito ? '★' : '☆'}</button>
                </td>
                <td>{p.nome}{p.estimado && <Selo />}{!p.ativo && <span className="tag">inativo</span>}</td>
                <td>{p.categoria}</td>
                <td>{p.origem === 'propria' ? 'Própria' : 'Terceirizado'}</td>
                <td className="n">{formatarNumero(p.maoDeObraPct, 1).replace(/,0$/, '')}%</td>
                <td className="acoes-linha">
                  <button type="button" className="btn peq" aria-label="Duplicar" title={`Duplicar ${p.nome}`}
                    onClick={(e) => { e.stopPropagation(); void duplicar(p.id) }}><Copy /> Duplicar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!carregando && visiveis.length === 0 && <div className="vazio">Nenhum produto encontrado</div>}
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
