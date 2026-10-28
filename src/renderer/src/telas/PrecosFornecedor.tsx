import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { formatarReais } from '@shared/dinheiro'
import type { Material } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { useAviso } from '../aviso'
import { descreverCusto } from '../custo'

interface Preco { id?: number; materialId: number; fornecedorId: number | null; custoCompra: number; qtdCompra: number; padrao: boolean }
interface Forn { id: number; nome: string; ativo: boolean }

export function usaQtd(tipo: Material['tipo']): boolean {
  return tipo === 'bobina' || tipo === 'folha' || tipo === 'unidade'
}
export function rotuloQtd(tipo: Material['tipo']): string {
  return tipo === 'bobina' ? 'Comprimento (cm)' : tipo === 'folha' ? 'Folhas no pacote' : 'Unidades'
}

/** Material de lote: os custos estão na tabela de lotes; aqui só se escolhe o fornecedor (gravado no preço padrão, que o relatório usa). */
export function FornecedorDoLote({ material, fornecedores }: { material: Material; fornecedores: Forn[] }): React.JSX.Element {
  const { chamar } = useAviso()
  const [padrao, setPadrao] = useState<Preco | null>(null)

  const carregar = useCallback(async () => {
    const v = await chamar(window.api.listarPrecos(material.id))
    if (v) setPadrao(v.find((p) => p.padrao) ?? null)
  }, [chamar, material.id])
  useEffect(() => { void carregar() }, [carregar])

  async function mudar(fornecedorId: number | null): Promise<void> {
    const p = padrao ?? { materialId: material.id, fornecedorId: null, custoCompra: 0, qtdCompra: 1, padrao: true }
    const id = await chamar(window.api.salvarPreco({ ...p, fornecedorId }))
    if (id !== undefined) await carregar()
  }

  const atual = padrao?.fornecedorId ?? null
  return (
    <div className="secao">
      <div className="campo">
        <label htmlFor="lote-forn">Fornecedor</label>
        <select id="lote-forn" value={atual ?? ''} onChange={(e) => void mudar(e.target.value === '' ? null : Number(e.target.value))}>
          <option value="">Sem fornecedor</option>
          {fornecedores.filter((f) => f.ativo || f.id === atual).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </select>
      </div>
      <div className="sub">Os custos da tabela de lotes são deste fornecedor e entram no relatório no nome dele.</div>
    </div>
  )
}

export function PrecosFornecedor({ material, fornecedores, aoMudar }: {
  material: Material; fornecedores: Forn[]; aoMudar: () => Promise<void>
}): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const [precos, setPrecos] = useState<Preco[]>([])
  const [edit, setEdit] = useState<Preco | null>(null)
  const [custo, setCusto] = useState<number | null>(null)
  const [qtd, setQtd] = useState<number | null>(null)

  const carregar = useCallback(async () => {
    const v = await chamar(window.api.listarPrecos(material.id))
    if (v) setPrecos(v)
  }, [chamar, material.id])
  useEffect(() => { void carregar() }, [carregar, material.custoCompra, material.qtdCompra])

  const nomeForn = (id: number | null): string => (id === null ? 'Sem fornecedor' : fornecedores.find((f) => f.id === id)?.nome ?? `Fornecedor ${id}`)

  function abrir(p: Preco): void { setEdit(p); setCusto(p.custoCompra); setQtd(p.qtdCompra) }

  async function salvar(): Promise<void> {
    if (!edit || custo === null || qtd === null || qtd <= 0) return
    const id = await chamar(window.api.salvarPreco({ ...edit, custoCompra: custo, qtdCompra: qtd }))
    if (id !== undefined) { setEdit(null); await carregar(); await aoMudar() }
  }
  async function tornarPadrao(p: Preco): Promise<void> {
    if (p.id === undefined) return
    if (await tentar(window.api.definirPadrao(p.id))) { await carregar(); await aoMudar() }
  }

  return (
    <div className="secao">
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span className="lbl">Preços por fornecedor</span>
        <button type="button" className="btn peq" style={{ marginLeft: 'auto' }}
          onClick={() => abrir({ materialId: material.id, fornecedorId: null, custoCompra: 0, qtdCompra: usaQtd(material.tipo) ? material.qtdCompra : 1, padrao: false })}>
          <Plus /> Adicionar preço
        </button>
      </div>
      {precos.length === 0 ? <div className="sub">Nenhum preço cadastrado.</div> : (
        <table>
          <thead><tr><th>Fornecedor</th><th className="n">Preço</th><th /></tr></thead>
          <tbody>
            {precos.map((p) => (
              <tr key={p.id}>
                <td>{nomeForn(p.fornecedorId)}{p.padrao && <span className="tag">padrão</span>}</td>
                <td className="n">
                  {descreverCusto({ ...material, custoCompra: p.custoCompra, qtdCompra: p.qtdCompra }) ?? formatarReais(p.custoCompra)}
                </td>
                <td className="n">
                  {!p.padrao && <button type="button" className="btn peq" onClick={() => void tornarPadrao(p)}>Tornar padrão</button>}{' '}
                  <button type="button" className="btn peq" onClick={() => abrir(p)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {edit && (
        <div className="grade3" style={{ alignItems: 'end' }}>
          <div className="campo">
            <label htmlFor="preco-forn">Fornecedor</label>
            <select id="preco-forn" value={edit.fornecedorId ?? ''} onChange={(e) => setEdit({ ...edit, fornecedorId: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">Sem fornecedor</option>
              {fornecedores.filter((f) => f.ativo || f.id === edit.fornecedorId).map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </div>
          <CampoReais rotulo="Custo da compra" valor={custo} onChange={setCusto} />
          {usaQtd(material.tipo)
            ? <CampoMedida rotulo={rotuloQtd(material.tipo)} valor={qtd} onChange={setQtd} />
            : <div />}
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
            <button type="button" className="btn prim peq" disabled={custo === null || qtd === null || qtd <= 0} onClick={() => void salvar()}>Salvar preço</button>
            <button type="button" className="btn peq" onClick={() => setEdit(null)}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  )
}
