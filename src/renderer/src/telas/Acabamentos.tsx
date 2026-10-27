import { useState } from 'react'
import { Plus } from 'lucide-react'
import { formatarReais, normalizarBusca } from '@shared/dinheiro'
import type { Acabamento, CobrancaAcabamento } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { useAviso } from '../aviso'
import { Dialogo, Selo, Topo } from '../ui'
import { useLista } from '../useLista'

const COBRANCA: Record<CobrancaAcabamento, string> = {
  unidade: 'Por unidade',
  metro_largura: 'Por metro de largura',
  metro_contorno: 'Por metro de contorno',
  fixo: 'Valor fixo',
  folha: 'Por folha',
}

const VAZIO: Acabamento = { id: 0, nome: '', cobranca: 'unidade', custo: 0, sugestaoCadaCm: null, ativo: true, estimado: false }

export default function Acabamentos(): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const { lista, recarregar } = useLista<Acabamento>(() => window.api.listarAcabamentos())
  const [edit, setEdit] = useState<Acabamento | null>(null)
  const [custo, setCusto] = useState<number | null>(null)
  const [busca, setBusca] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(false)

  const q = normalizarBusca(busca)
  const visiveis = lista.filter((a) => (mostrarInativos || a.ativo) && normalizarBusca(a.nome).includes(q))

  function abrir(a: Acabamento): void { setEdit(a); setCusto(a.custo) }

  async function salvar(): Promise<void> {
    if (!edit || !edit.nome.trim() || custo === null) return
    const id = await chamar(window.api.salvarAcabamento({ ...edit, nome: edit.nome.trim(), custo }))
    if (id !== undefined) { setEdit(null); await recarregar() }
  }
  async function desativar(): Promise<void> {
    if (!edit) return
    if (await tentar(window.api.desativarAcabamento(edit.id))) { setEdit(null); await recarregar() }
  }

  return (
    <>
      <Topo titulo="Acabamentos">
        <button type="button" className="btn prim" onClick={() => abrir(VAZIO)}><Plus /> Novo acabamento</button>
      </Topo>
      <section className="cartao">
        <div className="barra">
          <input type="search" className="busca" placeholder="Buscar acabamento…" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <label className="chk"><input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos</label>
        </div>
        <table>
          <thead><tr><th>Nome</th><th>Cobrança</th><th className="n">Custo</th></tr></thead>
          <tbody>
            {visiveis.map((a) => (
              <tr key={a.id} className={`clic${a.ativo ? '' : ' inativo'}`} onClick={() => abrir(a)}>
                <td>{a.nome}{a.estimado && <Selo />}{!a.ativo && <span className="tag">inativo</span>}</td>
                <td>{COBRANCA[a.cobranca]}</td>
                <td className="n">{formatarReais(a.custo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 && <div className="vazio">Nenhum acabamento encontrado</div>}
      </section>

      {edit && (
        <Dialogo
          titulo={edit.id ? 'Editar acabamento' : 'Novo acabamento'} onFechar={() => setEdit(null)}
          rodape={<>
            {edit.id !== 0 && edit.ativo && <button type="button" className="btn" onClick={() => void desativar()}>Desativar</button>}
            <span className="espaco" />
            <button type="button" className="btn" onClick={() => setEdit(null)}>Cancelar</button>
            <button type="button" className="btn prim" disabled={!edit.nome.trim() || custo === null} onClick={() => void salvar()}>Salvar</button>
          </>}
        >
          <div className="campo">
            <label htmlFor="ac-nome">Nome</label>
            <input id="ac-nome" type="text" value={edit.nome} autoFocus onChange={(e) => setEdit({ ...edit, nome: e.target.value })} />
          </div>
          <div className="grade3">
            <div className="campo">
              <label htmlFor="ac-cobranca">Como cobra</label>
              <select id="ac-cobranca" value={edit.cobranca} onChange={(e) => setEdit({ ...edit, cobranca: e.target.value as CobrancaAcabamento })}>
                {Object.entries(COBRANCA).map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
              </select>
            </div>
            <CampoReais rotulo="Custo" valor={custo} onChange={setCusto} />
            <CampoMedida rotulo="Sugerir a cada (cm)" sufixo="cm" valor={edit.sugestaoCadaCm} onChange={(v) => setEdit({ ...edit, sugestaoCadaCm: v })} />
          </div>
          <label className="chk"><input type="checkbox" checked={edit.estimado} onChange={(e) => setEdit({ ...edit, estimado: e.target.checked })} /> Valor estimado — conferir</label>
          {edit.id !== 0 && !edit.ativo && (
            <label className="chk"><input type="checkbox" checked={edit.ativo} onChange={(e) => setEdit({ ...edit, ativo: e.target.checked })} /> Ativo</label>
          )}
        </Dialogo>
      )}
    </>
  )
}
