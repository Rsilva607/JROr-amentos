import { useMemo, useState } from 'react'
import { Plus, TrendingUp } from 'lucide-react'
import { normalizarBusca } from '@shared/dinheiro'
import type { Material } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { useAviso } from '../aviso'
import { NOMES_TIPO, descreverCusto } from '../custo'
import { Dialogo, Selo, Topo } from '../ui'
import { useLista } from '../useLista'
import { EditorMaterial, MATERIAL_VAZIO } from './EditorMaterial'

interface Forn { id: number; nome: string; ativo: boolean }
interface Cat { id: number; nome: string; ativo: boolean }

function Reajuste({ categorias, materiais, aoFechar, aoConcluir }: {
  categorias: string[]; materiais: Material[]; aoFechar: () => void; aoConcluir: () => Promise<void>
}): React.JSX.Element {
  const { chamar, informar } = useAviso()
  const [categoria, setCategoria] = useState(categorias[0] ?? '')
  const [pct, setPct] = useState<number | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const quantos = materiais.filter((m) => m.ativo && m.categoria === categoria).length

  async function aplicar(): Promise<void> {
    if (pct === null) return
    const n = await chamar(window.api.reajustarCategoria(categoria, pct))
    if (n === undefined) return
    informar(`${n} ${n === 1 ? 'material reajustado' : 'materiais reajustados'} em ${categoria}.`)
    await aoConcluir()
  }

  return (
    <Dialogo
      titulo="Reajustar categoria" onFechar={aoFechar} estreito
      rodape={confirmando
        ? <>
          <span className="espaco" />
          <button type="button" className="btn" onClick={() => setConfirmando(false)}>Voltar</button>
          <button type="button" className="btn prim" onClick={() => void aplicar()}>Confirmar reajuste</button>
        </>
        : <>
          <span className="espaco" />
          <button type="button" className="btn" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="btn prim" disabled={pct === null || quantos === 0} onClick={() => setConfirmando(true)}>Continuar</button>
        </>}
    >
      {confirmando
        ? <p style={{ margin: 0 }}>Isso vai alterar <b>{quantos}</b> {quantos === 1 ? 'material' : 'materiais'} da categoria <b>{categoria}</b> em <b>{pct}%</b>. Os custos antigos ficam no histórico.</p>
        : <>
          <div className="campo">
            <label htmlFor="rj-cat">Categoria</label>
            <select id="rj-cat" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <CampoMedida rotulo="Reajuste (%) — use negativo para baixar" sufixo="%" valor={pct} onChange={setPct} />
          <div className="sub">{quantos} {quantos === 1 ? 'material ativo' : 'materiais ativos'} nesta categoria.</div>
        </>}
    </Dialogo>
  )
}

export default function Materiais(): React.JSX.Element {
  const { lista, carregando, recarregar } = useLista<Material>(() => window.api.listarMateriais())
  const { lista: fornecedores } = useLista<Forn>(() => window.api.listarFornecedores())
  const { lista: cats } = useLista<Cat>(() => window.api.listarCategorias())
  const [busca, setBusca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [reajustando, setReajustando] = useState(false)

  const categorias = useMemo(() => [...new Set(lista.map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [lista])
  // editor: categorias da tela Categorias + as que só os materiais usam (Máquinas, Estrutura…)
  const categoriasEditor = useMemo(() => [...new Set([...cats.filter((c) => c.ativo).map((c) => c.nome), ...categorias])]
    .sort((a, b) => a.localeCompare(b, 'pt-BR')), [cats, categorias])
  const categoriasAtivas = useMemo(() => [...new Set(lista.filter((m) => m.ativo).map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [lista])

  const q = normalizarBusca(busca)
  const visiveis = lista.filter((m) =>
    (mostrarInativos || m.ativo) && (categoria === '' || m.categoria === categoria) && normalizarBusca(m.nome).includes(q))

  const editando = editId === null ? null : editId === 0 ? MATERIAL_VAZIO : lista.find((m) => m.id === editId) ?? null

  async function aoSalvar(): Promise<void> {
    setEditId(null)
    await recarregar()
  }

  return (
    <>
      <Topo titulo="Materiais">
        <button type="button" className="btn" onClick={() => setReajustando(true)} disabled={categoriasAtivas.length === 0}><TrendingUp /> Reajustar categoria…</button>
        <button type="button" className="btn prim" onClick={() => setEditId(0)}><Plus /> Novo material</button>
      </Topo>
      <section className="cartao">
        <div className="barra">
          <input type="search" className="busca" placeholder="Buscar material…" aria-label="Buscar material" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select aria-label="Filtrar por categoria" style={{ width: 220 }} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas as categorias</option>
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="chk"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos</label>
        </div>
        <table>
          <thead><tr><th>Material</th><th>Categoria</th><th>Tipo</th><th className="n">Custo</th></tr></thead>
          <tbody>
            {visiveis.map((m) => (
              <tr key={m.id} className={`clic${m.ativo ? '' : ' inativo'}`} onClick={() => setEditId(m.id)}>
                <td>{m.nome}{m.estimado && <Selo />}{!m.ativo && <span className="tag">inativo</span>}</td>
                <td>{m.categoria}</td>
                <td>{NOMES_TIPO[m.tipo]}</td>
                <td className="n">{descreverCusto(m) ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!carregando && visiveis.length === 0 && <div className="vazio">Nenhum material encontrado</div>}
      </section>

      {editando && (
        <EditorMaterial
          key={editando.id}
          material={editando}
          categorias={categoriasEditor}
          fornecedores={fornecedores}
          aoSalvar={aoSalvar}
          aoFechar={() => setEditId(null)}
          aoMudar={recarregar}
        />
      )}
      {reajustando && (
        <Reajuste categorias={categoriasAtivas} materiais={lista} aoFechar={() => setReajustando(false)}
          aoConcluir={async () => { setReajustando(false); await recarregar() }} />
      )}
    </>
  )
}
