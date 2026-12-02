import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Layers, ListFilter, Pencil, Plus, TrendingUp, TriangleAlert } from 'lucide-react'
import { normalizarBusca } from '@shared/dinheiro'
import type { Material, TipoMaterial } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { useAviso } from '../aviso'
import { BuscaCadastro, ChaveInativos, FiltroChips, TopoCadastro, plural } from '../componentes/Cadastros'
import { NOMES_TIPO, descreverCusto } from '../custo'
import { Dialogo, Selo } from '../ui'
import { useLista } from '../useLista'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'
import { EditorMaterial, MATERIAL_VAZIO } from './EditorMaterial'

interface Forn { id: number; nome: string; ativo: boolean }
interface Cat { id: number; nome: string; ativo: boolean }

const COR_TIPO: Record<TipoMaterial, string> = {
  bobina: 'var(--c)', chapa: 'var(--m)', area: 'var(--y)', unidade: 'var(--texto2)',
  barra: 'var(--lucro)', lote: 'var(--apagado)', folha: 'var(--peca-borda)',
}

/** "R$ 38,00 por metro linear" → valor "R$ 38,00" e sufixo "por metro linear" (em cinza). */
function separarCusto(texto: string | null): { valor: string; sufixo: string } {
  if (texto === null) return { valor: '—', sufixo: '' }
  const m = /^(R\$\s*[\d.,]+)\s*(.*)$/.exec(texto)
  return m ? { valor: m[1], sufixo: m[2] } : { valor: texto, sufixo: '' }
}

function Reajuste({ categorias, materiais, aoFechar, aoConcluir }: {
  categorias: string[]; materiais: Material[]; aoFechar: () => void; aoConcluir: () => Promise<void>
}): React.JSX.Element {
  const { chamar, avisar } = useAviso()
  const [categoria, setCategoria] = useState(categorias[0] ?? '')
  const [pct, setPct] = useState<number | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const quantos = materiais.filter((m) => m.ativo && m.categoria === categoria).length

  async function aplicar(): Promise<void> {
    if (pct === null) return
    const n = await chamar(window.api.reajustarCategoria(categoria, pct))
    if (n === undefined) return
    avisar('ok', `${n} ${n === 1 ? 'material reajustado' : 'materiais reajustados'} em ${categoria}.`)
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
  const [soEstimados, setSoEstimados] = useState(false)
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [reajustando, setReajustando] = useState(false)

  const categorias = useMemo(() => [...new Set(lista.map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [lista])
  // editor: categorias da tela Categorias + as que só os materiais usam (Máquinas, Estrutura…)
  const categoriasEditor = useMemo(() => [...new Set([...cats.filter((c) => c.ativo).map((c) => c.nome), ...categorias])]
    .sort((a, b) => a.localeCompare(b, 'pt-BR')), [cats, categorias])
  const categoriasAtivas = useMemo(() => [...new Set(lista.filter((m) => m.ativo).map((m) => m.categoria))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [lista])

  const q = normalizarBusca(busca)
  const noEscopo = lista.filter((m) => mostrarInativos || m.ativo)
  const estimados = noEscopo.filter((m) => m.estimado).length
  const visiveis = noEscopo.filter((m) =>
    (categoria === '' || m.categoria === categoria) && (!soEstimados || m.estimado) && normalizarBusca(m.nome).includes(q))
  const nomeFornecedor = (id: number | null | undefined) => fornecedores.find((f) => f.id === id)?.nome ?? '—'

  const editando = editId === null ? null : editId === 0 ? MATERIAL_VAZIO : lista.find((m) => m.id === editId) ?? null

  async function aoSalvar(): Promise<void> {
    setEditId(null)
    await recarregar()
  }

  return (
    <>
      <TopoCadastro titulo="Materiais" contagem={plural(lista.filter((m) => m.ativo).length, 'ativo', 'ativos')}>
        <button type="button" className="btn" onClick={() => setReajustando(true)} disabled={categoriasAtivas.length === 0}><TrendingUp /> Reajustar categoria</button>
        <button type="button" className="btn prim" onClick={() => setEditId(0)}><Plus /> Novo material</button>
      </TopoCadastro>
      <section className="cartao">
        <div className="barra cad-barra">
          <BuscaCadastro placeholder="Buscar material" rotulo="Buscar material" valor={busca} onChange={setBusca} />
          <FiltroChips opcoes={[{ id: '', rotulo: 'Todos' }, ...categorias.map((c) => ({ id: c, rotulo: c }))]} valor={categoria} onChange={setCategoria} rotulo="Filtrar por categoria" />
          <div className="cad-dir">
            {(estimados > 0 || soEstimados) && (
              <button type="button" className={`chip cad-est${soEstimados ? ' on' : ''}`} aria-pressed={soEstimados} onClick={() => setSoEstimados(!soEstimados)}>
                <TriangleAlert aria-hidden="true" />{estimados} para conferir
              </button>
            )}
            <ChaveInativos ligado={mostrarInativos} onChange={setMostrarInativos} />
          </div>
        </div>
        <table className="cad-tab">
          <thead><tr><th>Material</th><th>Tipo</th><th>Fornecedor</th><th className="n">Custo</th><th /></tr></thead>
          <tbody>
            {visiveis.map((m) => {
              const custo = separarCusto(descreverCusto(m))
              return (
                <tr key={m.id} className={`clic${m.ativo ? '' : ' inativo'}`} onClick={() => setEditId(m.id)}>
                  <td>
                    <b className="cad-forte">{m.nome}</b>{m.estimado && <Selo />}{!m.ativo && <span className="tag">inativo</span>}
                    <div className="sub">{m.categoria}</div>
                  </td>
                  <td><span className="cad-tipo" style={{ '--tc': COR_TIPO[m.tipo] } as CSSProperties}>{NOMES_TIPO[m.tipo]}</span></td>
                  <td className="cad-fraco">{nomeFornecedor(m.fornecedorId)}</td>
                  <td className="n"><span className="cad-custo">{custo.valor} <small>{custo.sufixo}</small></span></td>
                  <td className="cad-acoes">
                    <button type="button" className="icone" aria-label="Editar" title={`Editar ${m.nome}`}
                      onClick={(e) => { e.stopPropagation(); setEditId(m.id) }}><Pencil /></button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {carregando && <Carregando />}
        {!carregando && visiveis.length === 0 && (
          busca.trim() !== ''
            ? <NadaEncontrado termo={busca} onLimpar={() => setBusca('')}><button type="button" className="btn" onClick={() => setEditId(0)}><Plus /> Cadastrar material</button></NadaEncontrado>
            : lista.length === 0
              ? <Vazio icone={Layers} titulo="Nenhum material cadastrado" texto="Cadastre os materiais com o preço de compra para calcular os produtos."><button type="button" className="btn prim" onClick={() => setEditId(0)}><Plus /> Cadastrar material</button></Vazio>
              : <Vazio pequeno icone={ListFilter} titulo="Nada com estes filtros" texto="Troque o filtro para ver outros materiais." />
        )}
        <div className="cad-rod"><span><b className="cad-est-texto">estimado</b> = valor ainda não confirmado com o fornecedor</span><span>clique na linha para editar e ver o histórico de preço</span></div>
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
