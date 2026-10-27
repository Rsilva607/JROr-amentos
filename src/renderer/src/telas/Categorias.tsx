import { useState } from 'react'
import { Plus } from 'lucide-react'
import { CampoMedida } from '../CampoMedida'
import { useAviso } from '../aviso'
import { Dialogo, ICONES, Icone, Topo } from '../ui'
import { useLista } from '../useLista'

interface Cat { id: number; nome: string; icone: string; ordem: number; ativo: boolean }

export default function Categorias(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, recarregar } = useLista<Cat>(() => window.api.listarCategorias())
  const [edit, setEdit] = useState<Cat | null>(null)
  const [mostrarInativos, setMostrarInativos] = useState(false)

  const visiveis = lista.filter((c) => mostrarInativos || c.ativo).sort((a, b) => a.ordem - b.ordem)

  async function salvar(): Promise<void> {
    if (!edit || !edit.nome.trim()) return
    const id = await chamar(window.api.salvarCategoria({ ...edit, nome: edit.nome.trim() }))
    if (id !== undefined) { setEdit(null); await recarregar() }
  }
  async function desativar(): Promise<void> {
    if (!edit) return
    if (await tentar(window.api.desativarCategoria(edit.id))) { setEdit(null); await recarregar() }
  }
  function novo(): void {
    const proxima = lista.reduce((m, c) => Math.max(m, c.ordem), 0) + 1
    setEdit({ id: 0, nome: '', icone: 'tag', ordem: proxima, ativo: true })
  }

  return (
    <>
      <Topo titulo="Categorias">
        <button type="button" className="btn prim" onClick={novo}><Plus /> Nova categoria</button>
      </Topo>
      <section className="cartao">
        <div className="barra">
          <label className="chk"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativas</label>
        </div>
        <table>
          <thead><tr><th style={{ width: 56 }}>Ícone</th><th>Nome</th><th className="n">Ordem</th><th>Situação</th></tr></thead>
          <tbody>
            {visiveis.map((c) => (
              <tr key={c.id} className={`clic${c.ativo ? '' : ' inativo'}`} onClick={() => setEdit(c)}>
                <td><span className="ic-cel"><Icone nome={c.icone} /></span></td>
                <td>{c.nome}</td><td className="n">{c.ordem}</td><td>{c.ativo ? 'Ativa' : 'Inativa'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && <div className="vazio">Nenhuma categoria cadastrada</div>}
      </section>

      {edit && (
        <Dialogo
          titulo={edit.id ? 'Editar categoria' : 'Nova categoria'} onFechar={() => setEdit(null)}
          rodape={<>
            {edit.id !== 0 && edit.ativo && <button type="button" className="btn" onClick={() => void desativar()}>Desativar</button>}
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setEdit(null)}>Cancelar</button>
            <button type="button" className="btn prim" disabled={!edit.nome.trim()} onClick={() => void salvar()}>Salvar</button>
          </>}
        >
          <div className="grade2">
            <div className="campo">
              <label htmlFor="cat-nome">Nome</label>
              <input id="cat-nome" type="text" value={edit.nome} autoFocus onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
            </div>
            <CampoMedida rotulo="Ordem" valor={edit.ordem} onChange={(v) => setEdit({ ...edit, ordem: v === null ? 0 : Math.round(v) })} />
          </div>
          <div className="campo">
            <span className="rot">Ícone</span>
            <div className="icones">
              {Object.keys(ICONES).map((nome) => (
                <button key={nome} type="button" title={nome} aria-label={`Ícone ${nome}`} aria-pressed={edit.icone === nome} onClick={() => setEdit({ ...edit, icone: nome })}>
                  <Icone nome={nome} />
                </button>
              ))}
            </div>
          </div>
          {edit.id !== 0 && !edit.ativo && (
            <label className="chk"><input type="checkbox" checked={edit.ativo} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} /> Ativa</label>
          )}
        </Dialogo>
      )}
    </>
  )
}
