import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { formatarReais } from '@shared/dinheiro'
import type { Lote, Material, TipoMaterial } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { CampoReais } from '../CampoReais'
import { GraficoHistorico } from '../GraficoHistorico'
import { useAviso } from '../aviso'
import { NOMES_TIPO, dataBr, descreverCusto, unidadeExibicao } from '../custo'
import { Confirmar, Dialogo, Selo } from '../ui'
import { FornecedorDoLote, PrecosFornecedor, rotuloQtd, usaQtd } from './PrecosFornecedor'

interface Forn { id: number; nome: string; ativo: boolean }
interface Hist { data: string; custoAntigo: number; custoNovo: number }
interface LoteR { quantidade: number | null; custo: number | null; prazoDias: number | null; maoDeObraPct: number | null }
interface Rascunho {
  id: number; nome: string; categoria: string; tipo: TipoMaterial
  custo: number | null; qtd: number | null; largura: number | null; altura: number | null; perda: number | null
  compraCada: number | null
  lotes: LoteR[]; estimado: boolean; ativo: boolean
}

const TIPOS = Object.keys(NOMES_TIPO) as TipoMaterial[]
/** Valor da opção "Nova categoria…" do select (troca o select por um campo de texto). */
const NOVA = '__nova'

export const MATERIAL_VAZIO: Material = {
  id: 0, nome: '', categoria: '', tipo: 'area', custoCompra: 0, qtdCompra: 1, larguraCm: null, alturaCm: null,
  perdaPct: 0, lotes: [], ativo: true, estimado: false,
}

function doMaterial(m: Material): Rascunho {
  return {
    id: m.id, nome: m.nome, categoria: m.categoria, tipo: m.tipo,
    custo: m.id === 0 ? null : m.custoCompra, qtd: m.qtdCompra, largura: m.larguraCm, altura: m.alturaCm, perda: m.perdaPct,
    lotes: m.lotes.map((l) => ({ ...l })), estimado: m.estimado, ativo: m.ativo, compraCada: m.compraCadaCm ?? null,
  }
}

const pos = (n: number | null): n is number => n !== null && n > 0

/** Valida o rascunho conforme o tipo; devolve o Material pronto ou a mensagem do que falta. */
export function montarMaterial(r: Rascunho): { material: Material } | { erro: string } {
  if (!r.nome.trim()) return { erro: 'Informe o nome do material.' }
  if (!r.categoria.trim()) return { erro: 'Informe a categoria.' }
  // bobina comprada de X em X cm: o arredondamento já cobre a sobra, então a perda fica 0
  const compraCadaCm = r.tipo === 'bobina' && pos(r.compraCada) ? r.compraCada : null
  const base = {
    id: r.id, nome: r.nome.trim(), categoria: r.categoria.trim(), tipo: r.tipo, perdaPct: compraCadaCm ? 0 : r.perda ?? 0,
    ativo: r.ativo, estimado: r.estimado, compraCadaCm,
  }
  if (r.tipo === 'lote') {
    if (r.lotes.length === 0) return { erro: 'Adicione pelo menos um lote.' }
    const lotes: Lote[] = []
    for (const l of r.lotes) {
      if (!pos(l.quantidade) || l.custo === null) return { erro: 'Preencha quantidade e custo de todos os lotes.' }
      lotes.push({ quantidade: l.quantidade, custo: l.custo, prazoDias: l.prazoDias ?? 0, maoDeObraPct: l.maoDeObraPct })
    }
    return { material: { ...base, perdaPct: 0, custoCompra: 0, qtdCompra: 1, larguraCm: null, alturaCm: null, lotes } }
  }
  if (r.custo === null) return { erro: 'Informe o custo.' }
  const qtd = usaQtd(r.tipo) ? r.qtd : 1
  if (!pos(qtd)) return { erro: `Informe ${rotuloQtd(r.tipo).toLowerCase()}.` }
  let larguraCm: number | null = null
  let alturaCm: number | null = null
  if (r.tipo === 'bobina' || r.tipo === 'barra') {
    if (!pos(r.largura)) return { erro: r.tipo === 'bobina' ? 'Informe a largura útil da bobina.' : 'Informe o comprimento da barra.' }
    larguraCm = r.largura
  }
  if (r.tipo === 'chapa' || r.tipo === 'folha') {
    if (!pos(r.largura) || !pos(r.altura)) return { erro: 'Informe largura e altura.' }
    larguraCm = r.largura
    alturaCm = r.altura
  }
  return { material: { ...base, custoCompra: r.custo, qtdCompra: qtd, larguraCm, alturaCm, lotes: [] } }
}

export function EditorMaterial({ material, categorias, fornecedores, aoSalvar, aoFechar, aoMudar }: {
  material: Material
  categorias: string[]
  fornecedores: Forn[]
  /** Chamado após gravar, desativar ou excluir (recarrega a lista e fecha). */
  aoSalvar: () => Promise<void>
  aoFechar: () => void
  /** Chamado após mudanças de preço que não fecham o editor. */
  aoMudar: () => Promise<void>
}): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const [r, setR] = useState<Rascunho>(() => doMaterial(material))
  const [tentou, setTentou] = useState(false)
  const [historico, setHistorico] = useState<Hist[]>([])
  const [uso, setUso] = useState<{ id: number; nome: string }[]>([])
  const [confirmar, setConfirmar] = useState<'desativar' | 'excluir' | null>(null)
  const existente = material.id !== 0
  const [novaCat, setNovaCat] = useState(false)
  const categoriasOpc = categorias.includes(material.categoria) || material.categoria === '' ? categorias : [...categorias, material.categoria]

  // custo/quantidade do preço padrão mudaram por fora (aba de fornecedores)
  useEffect(() => {
    setR((x) => ({ ...x, custo: existente ? material.custoCompra : x.custo, qtd: material.qtdCompra }))
  }, [existente, material.custoCompra, material.qtdCompra])

  const carregarExtras = useCallback(async () => {
    if (!existente) return
    const h = await chamar(window.api.historicoMaterial(material.id))
    if (h) setHistorico(h)
    const u = await chamar(window.api.usadoEm(material.id))
    if (u) setUso(u)
  }, [chamar, existente, material.id])
  useEffect(() => { void carregarExtras() }, [carregarExtras, material.custoCompra, material.qtdCompra])

  const montado = montarMaterial(r)
  const custoCalc = 'material' in montado ? descreverCusto(montado.material) : null
  const set = (p: Partial<Rascunho>): void => setR((x) => ({ ...x, ...p }))

  function mudarTipo(tipo: TipoMaterial): void {
    set({ tipo, qtd: usaQtd(tipo) ? (r.qtd === 1 ? null : r.qtd) : 1, lotes: tipo === 'lote' && r.lotes.length === 0 ? [{ quantidade: null, custo: null, prazoDias: null, maoDeObraPct: null }] : r.lotes })
  }
  const setLote = (i: number, p: Partial<LoteR>): void => set({ lotes: r.lotes.map((l, j) => (j === i ? { ...l, ...p } : l)) })

  async function salvar(): Promise<void> {
    setTentou(true)
    if (!('material' in montado)) return
    const id = await chamar(window.api.salvarMaterial(montado.material))
    if (id !== undefined) await aoSalvar()
  }
  async function executar(acao: 'desativar' | 'excluir'): Promise<void> {
    setConfirmar(null)
    const ok = acao === 'desativar'
      ? await tentar(window.api.desativarMaterial(material.id))
      : await tentar(window.api.excluirMaterial(material.id))
    if (ok) await aoSalvar()
  }

  const un = unidadeExibicao(r.tipo)
  const serie = historico.length > 0 ? [historico[0].custoAntigo, ...historico.map((h) => h.custoNovo)].map((v) => v * un.fator) : []
  const emUso = uso.length > 0
  const nomesUso = uso.map((u) => u.nome).join(', ')

  return (
    <>
      <Dialogo
        titulo={existente ? 'Editar material' : 'Novo material'} onFechar={aoFechar}
        rodape={<>
          {existente && (
            <>
              <button type="button" className="btn" disabled={emUso} title={emUso ? `Não dá para excluir: usado em ${nomesUso}` : undefined}
                onClick={() => setConfirmar('excluir')}><Trash2 /> Excluir</button>
              {material.ativo && <button type="button" className="btn" onClick={() => setConfirmar('desativar')}>Desativar</button>}
            </>
          )}
          <span className="espaco" />
          <button type="button" className="btn" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="btn prim" onClick={() => void salvar()}>Salvar</button>
        </>}
      >
        <div className="grade2">
          <div className="campo">
            <label htmlFor="mat-nome">Nome</label>
            <input id="mat-nome" type="text" value={r.nome} autoFocus onChange={(e) => set({ nome: e.target.value })} />
          </div>
          <div className="campo">
            <label htmlFor="mat-cat">Categoria</label>
            <select id="mat-cat" value={novaCat ? NOVA : r.categoria}
              onChange={(e) => { const v = e.target.value; setNovaCat(v === NOVA); set({ categoria: v === NOVA ? '' : v }) }}>
              <option value="">Escolha…</option>
              {categoriasOpc.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value={NOVA}>Nova categoria…</option>
            </select>
            {novaCat && (
              <input type="text" aria-label="Nome da nova categoria" placeholder="Nome da nova categoria" autoFocus style={{ marginTop: 6 }}
                value={r.categoria} onChange={(e) => set({ categoria: e.target.value })} />
            )}
          </div>
        </div>

        <div className="grade2">
          <div className="campo">
            <label htmlFor="mat-tipo">Como é comprado</label>
            <select id="mat-tipo" value={r.tipo} onChange={(e) => mudarTipo(e.target.value as TipoMaterial)}>
              {TIPOS.map((t) => <option key={t} value={t}>{NOMES_TIPO[t]}</option>)}
            </select>
          </div>
          {r.tipo === 'bobina' && !pos(r.compraCada) && <CampoMedida rotulo="Perda (%)" sufixo="%" valor={r.perda} onChange={(v) => set({ perda: v })} />}
        </div>

        {r.tipo === 'bobina' && (
          <>
            <CampoMedida rotulo="Largura útil (cm)" sufixo="cm" valor={r.largura} onChange={(v) => set({ largura: v })} />
            <div className="frase">
              Comprei <CampoMedida rotulo="Comprimento comprado (cm)" semRotuloVisivel sufixo="cm" valor={r.qtd} onChange={(v) => set({ qtd: v })} />
              por <CampoReais rotulo="Custo da compra" semRotuloVisivel valor={r.custo} onChange={(v) => set({ custo: v })} />
            </div>
            <CampoMedida rotulo="Comprado de quantos em quantos cm" sufixo="cm" valor={r.compraCada} onChange={(v) => set({ compraCada: v })} />
            <div className="sub">
              {pos(r.compraCada)
                ? `O comprimento usado arredonda para cima de ${r.compraCada} em ${r.compraCada} cm (ex.: 150 cm vira ${Math.ceil(150 / r.compraCada - 1e-9) * r.compraCada} cm). Sem perda: a sobra já está no arredondamento.`
                : 'Ex.: 100 = vendido de metro em metro (1,5 m vira 2 m). Em branco: cobra o comprimento exato + a perda.'}
            </div>
          </>
        )}
        {(r.tipo === 'chapa' || r.tipo === 'folha') && (
          <div className="grade2">
            <CampoMedida rotulo={r.tipo === 'chapa' ? 'Largura da chapa (cm)' : 'Largura da folha (cm)'} sufixo="cm" valor={r.largura} onChange={(v) => set({ largura: v })} />
            <CampoMedida rotulo={r.tipo === 'chapa' ? 'Altura da chapa (cm)' : 'Altura da folha (cm)'} sufixo="cm" valor={r.altura} onChange={(v) => set({ altura: v })} />
          </div>
        )}
        {r.tipo === 'chapa' && <CampoReais rotulo="Custo da chapa" valor={r.custo} onChange={(v) => set({ custo: v })} />}
        {r.tipo === 'folha' && (
          <div className="frase">
            Pacote de <CampoMedida rotulo="Folhas no pacote" semRotuloVisivel sufixo="folhas" valor={r.qtd} onChange={(v) => set({ qtd: v })} />
            por <CampoReais rotulo="Custo do pacote" semRotuloVisivel valor={r.custo} onChange={(v) => set({ custo: v })} />
          </div>
        )}
        {r.tipo === 'barra' && (
          <div className="grade2">
            <CampoMedida rotulo="Comprimento da barra (cm)" sufixo="cm" valor={r.largura} onChange={(v) => set({ largura: v })} />
            <CampoReais rotulo="Custo da barra" valor={r.custo} onChange={(v) => set({ custo: v })} />
          </div>
        )}
        {r.tipo === 'area' && <CampoReais rotulo="Custo por m²" valor={r.custo} onChange={(v) => set({ custo: v })} />}
        {r.tipo === 'unidade' && (
          <div className="frase">
            Comprei <CampoMedida rotulo="Unidades compradas" semRotuloVisivel sufixo="un." valor={r.qtd} onChange={(v) => set({ qtd: v })} />
            por <CampoReais rotulo="Custo da compra" semRotuloVisivel valor={r.custo} onChange={(v) => set({ custo: v })} />
          </div>
        )}
        {r.tipo === 'lote' && (
          <div className="secao">
            <span className="lbl">Lotes</span>
            <table>
              <thead><tr><th>Quantidade</th><th>Custo</th><th>Prazo (dias)</th><th>% mão de obra</th><th /></tr></thead>
              <tbody>
                {r.lotes.map((l, i) => (
                  <tr key={i}>
                    <td><CampoMedida rotulo={`Quantidade do lote ${i + 1}`} semRotuloVisivel valor={l.quantidade} onChange={(v) => setLote(i, { quantidade: v })} /></td>
                    <td><CampoReais rotulo={`Custo do lote ${i + 1}`} semRotuloVisivel valor={l.custo} onChange={(v) => setLote(i, { custo: v })} /></td>
                    <td><CampoMedida rotulo={`Prazo do lote ${i + 1}`} semRotuloVisivel valor={l.prazoDias} onChange={(v) => setLote(i, { prazoDias: v })} /></td>
                    <td><CampoMedida rotulo={`Mão de obra do lote ${i + 1}`} semRotuloVisivel sufixo="%" valor={l.maoDeObraPct} onChange={(v) => setLote(i, { maoDeObraPct: v })} /></td>
                    <td className="n"><button type="button" className="btn peq" aria-label={`Remover lote ${i + 1}`} onClick={() => set({ lotes: r.lotes.filter((_, j) => j !== i) })}><Trash2 /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="sub">Deixe a mão de obra em branco para usar a do produto.</div>
            <div><button type="button" className="btn peq" onClick={() => set({ lotes: [...r.lotes, { quantidade: null, custo: null, prazoDias: null, maoDeObraPct: null }] })}><Plus /> Adicionar lote</button></div>
          </div>
        )}

        <div className="custo-calc" aria-live="polite">Custo calculado: {custoCalc ?? '—'}</div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
          <label className="chk"><input type="checkbox" checked={r.estimado} onChange={(e) => set({ estimado: e.target.checked })} /> Valor estimado — conferir <Selo /></label>
          {existente && !r.ativo && <label className="chk"><input type="checkbox" checked={r.ativo} onChange={(e) => set({ ativo: e.target.checked })} /> Ativo</label>}
        </div>
        {tentou && 'erro' in montado && <div className="aviso" role="note">{montado.erro}</div>}

        {existente && (r.tipo === 'lote'
          ? <FornecedorDoLote material={material} fornecedores={fornecedores} />
          : <PrecosFornecedor material={material} fornecedores={fornecedores} aoMudar={aoMudar} />)}

        {existente && (
          <div className="secao">
            <span className="lbl">Usado em</span>
            {emUso
              ? <>
                <div>{nomesUso}</div>
                <div className="sub">Enquanto estiver em uso, o material não pode ser excluído. Você pode desativá-lo.</div>
              </>
              : <div className="sub">Nenhum produto usa este material.</div>}
          </div>
        )}

        {existente && (
          <div className="secao">
            <span className="lbl">Histórico de custo</span>
            {historico.length === 0
              ? <div className="sub">Sem alterações de custo ainda</div>
              : (
                <>
                  <GraficoHistorico pontos={serie} sufixo={un.sufixo} />
                  <table>
                    <thead><tr><th>Data</th><th className="n">Antigo</th><th className="n">Novo</th></tr></thead>
                    <tbody>
                      {[...historico].reverse().map((h, i) => (
                        <tr key={i}>
                          <td>{dataBr(h.data)}</td>
                          <td className="n">{formatarReais(h.custoAntigo * un.fator)}{un.sufixo}</td>
                          <td className="n">{formatarReais(h.custoNovo * un.fator)}{un.sufixo}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
          </div>
        )}
      </Dialogo>

      {confirmar === 'desativar' && (
        <Confirmar titulo="Desativar material" texto={`Desativar "${material.nome}"? Ele some das listas, mas continua valendo nos produtos que já o usam.`}
          rotuloSim="Sim, desativar" onSim={() => void executar('desativar')} onNao={() => setConfirmar(null)} />
      )}
      {confirmar === 'excluir' && (
        <Confirmar titulo="Excluir material" texto={`Excluir "${material.nome}" de vez? Isso não pode ser desfeito.`}
          rotuloSim="Sim, excluir" onSim={() => void executar('excluir')} onNao={() => setConfirmar(null)} />
      )}
    </>
  )
}
