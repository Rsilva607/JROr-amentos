import { useState } from 'react'
import { Plus, Truck } from 'lucide-react'
import { normalizarBusca } from '@shared/dinheiro'
import type { Material } from '@shared/motor/tipos'
import { useAviso } from '../aviso'
import { BuscaCadastro, ChaveInativos, TopoCadastro, plural } from '../componentes/Cadastros'
import { Avatar } from '../componentes/Visual'
import { Dialogo } from '../ui'
import { useLista } from '../useLista'
import { Carregando, NadaEncontrado, Vazio } from '../componentes/Estados'

interface Forn { id: number; nome: string; ativo: boolean }

export default function Fornecedores(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, carregando, recarregar } = useLista<Forn>(() => window.api.listarFornecedores())
  const [edit, setEdit] = useState<Forn | null>(null)
  const { lista: materiais } = useLista<Material>(() => window.api.listarMateriais())
  const [mostrarInativos, setMostrarInativos] = useState(false)
  const [busca, setBusca] = useState('')

  const q = normalizarBusca(busca)
  const visiveis = lista.filter((f) => (mostrarInativos || f.ativo) && normalizarBusca(f.nome).includes(q))
  const novo = (): void => setEdit({ id: 0, nome: '', ativo: true })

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
      <TopoCadastro titulo="Fornecedores" contagem={plural(lista.filter((f) => f.ativo).length, 'ativo', 'ativos')}>
        <button type="button" className="btn prim" onClick={novo}><Plus /> Novo fornecedor</button>
      </TopoCadastro>
      <section className="cartao">
        <div className="barra cad-barra">
          <BuscaCadastro placeholder="Buscar fornecedor" rotulo="Buscar fornecedor" valor={busca} onChange={setBusca} />
          <div className="cad-dir"><ChaveInativos ligado={mostrarInativos} onChange={setMostrarInativos} /></div>
        </div>
        <div className="cad-cards">
          {visiveis.map((f) => {
            const n = materiais.filter((m) => m.ativo && m.fornecedorId === f.id).length
            return (
              <button key={f.id} type="button" className={`cad-card${f.ativo ? '' : ' inativo'}`} onClick={() => setEdit(f)}>
                <span className="l1">
                  <Avatar nome={f.nome} indice={f.id} tamanho={40} />
                  <span className="cad-card-txt"><b>{f.nome}</b><span className="sub">{f.ativo ? 'Ativo' : 'Inativo'}</span></span>
                </span>
                <span className="cad-meta"><b>{n}</b> {n === 1 ? 'material' : 'materiais'}</span>
              </button>
            )
          })}
          <button type="button" className="cad-card cad-novo" onClick={novo}><Plus aria-hidden="true" />Novo fornecedor</button>
        </div>
        {carregando && <Carregando />}
        {!carregando && visiveis.length === 0 && (
          busca.trim() !== ''
            ? <NadaEncontrado termo={busca} onLimpar={() => setBusca('')}><button type="button" className="btn" onClick={novo}><Plus /> Cadastrar fornecedor</button></NadaEncontrado>
            : <Vazio pequeno icone={Truck} titulo="Nenhum fornecedor ativo" texto="Use o cartão Novo fornecedor para cadastrar." />
        )}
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
