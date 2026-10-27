import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useAviso } from '../aviso'
import { Dialogo, Topo } from '../ui'
import { useLista } from '../useLista'

interface Forn { id: number; nome: string; ativo: boolean }

export default function Fornecedores(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, recarregar } = useLista<Forn>(() => window.api.listarFornecedores())
  const [edit, setEdit] = useState<Forn | null>(null)
  const [mostrarInativos, setMostrarInativos] = useState(false)

  const visiveis = lista.filter((f) => mostrarInativos || f.ativo)

  async function salvar(): Promise<void> {
    if (!edit || !edit.nome.trim()) return
    const id = await chamar(window.api.salvarFornecedor({ ...edit, nome: edit.nome.trim() }))
    if (id !== undefined) { setEdit(null); await recarregar() }
  }
  async function desativar(): Promise<void> {
    if (!edit) return
    if (await tentar(window.api.desativarFornecedor(edit.id))) { setEdit(null); await recarregar() }
  }

  return (
    <>
      <Topo titulo="Fornecedores">
        <button type="button" className="btn prim" onClick={() => setEdit({ id: 0, nome: '', ativo: true })}><Plus /> Novo fornecedor</button>
      </Topo>
      <section className="cartao">
        <div className="barra">
          <label className="chk"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos</label>
        </div>
        <table>
          <thead><tr><th>Nome</th><th>Situação</th></tr></thead>
          <tbody>
            {visiveis.map((f) => (
              <tr key={f.id} className={`clic${f.ativo ? '' : ' inativo'}`} onClick={() => setEdit(f)}>
                <td>{f.nome}</td><td>{f.ativo ? 'Ativo' : 'Inativo'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && <div className="vazio">Nenhum fornecedor cadastrado</div>}
      </section>

      {edit && (
        <Dialogo
          titulo={edit.id ? 'Editar fornecedor' : 'Novo fornecedor'} onFechar={() => setEdit(null)} estreito
          rodape={<>
            {edit.id !== 0 && edit.ativo && <button type="button" className="btn" onClick={() => void desativar()}>Desativar</button>}
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setEdit(null)}>Cancelar</button>
            <button type="button" className="btn prim" disabled={!edit.nome.trim()} onClick={() => void salvar()}>Salvar</button>
          </>}
        >
          <div className="campo">
            <label htmlFor="forn-nome">Nome</label>
            <input id="forn-nome" type="text" value={edit.nome} autoFocus onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
          </div>
          {edit.id !== 0 && !edit.ativo && (
            <label className="chk"><input type="checkbox" checked={edit.ativo} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} /> Ativo</label>
          )}
        </Dialogo>
      )}
    </>
  )
}
