import { useState } from 'react'
import { Plus, Tag } from 'lucide-react'
import { CampoMedida } from '../CampoMedida'
import type { Produto } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { ChaveInativos, TopoCadastro, plural } from '../componentes/Cadastros'
import { Dialogo, ICONES, Icone } from '../ui'
import { useLista } from '../useLista'
import { Carregando, Vazio } from '../componentes/Estados'

interface Cat { id: number; nome: string; icone: string; ordem: number; ativo: boolean }

const CORES = ['var(--c-suave)', 'var(--m-suave)', 'var(--y-suave)', 'var(--lucro-suave)']

export default function Categorias(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, carregando, recarregar } = useLista<Cat>(() => window.api.listarCategorias())
  const { lista: produtos } = useLista<Produto>(() => window.api.listarProdutos())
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
      <TopoCadastro titulo="Categorias" contagem={plural(lista.filter((c) => c.ativo).length, 'ativa', 'ativas')}>
        <button type="button" className="btn prim" onClick={novo}><Plus /> Nova categoria</button>
      </TopoCadastro>
      <section className="cartao">
        <div className="barra cad-barra">
          <span className="cad-dica">A ordem aqui é a ordem em que as categorias aparecem ao adicionar um produto no orçamento.</span>
          <div className="cad-dir"><ChaveInativos ligado={mostrarInativos} onChange={setMostrarInativos} rotulo="Mostrar inativas" /></div>
        </div>
        <div className="cad-cards">
          {visiveis.map((c, i) => {
            const n = produtos.filter((p) => p.ativo && p.categoria === c.nome).length
            return (
              <button key={c.id} type="button" className={`cad-card${c.ativo ? '' : ' inativo'}`} onClick={() => setEdit(c)}>
                <span className="l1">
                  <span className="ic-cel" style={{ background: CORES[i % CORES.length] }}><Icone nome={c.icone} /></span>
                  <span className="cad-card-txt">
                    <b>{c.nome}</b>
                    <span className="sub">{n === 0 ? 'nenhum produto ainda' : plural(n, 'produto', 'produtos')}{!c.ativo && <span className="tag">inativa</span>}</span>
                  </span>
                  <span className="cad-ordem">{c.ordem}º</span>
                </span>
              </button>
            )
          })}
          <button type="button" className="cad-card cad-novo cad-novo-baixo" onClick={novo}><Plus aria-hidden="true" />Nova categoria</button>
        </div>
        {carregando && <Carregando />}
        {!carregando && visiveis.length === 0 && <Vazio pequeno icone={Tag} titulo="Nenhuma categoria ativa" texto="Use o cartão Nova categoria para cadastrar." />}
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
