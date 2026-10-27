import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { formatarNumero, formatarReais } from '@shared/dinheiro'
import { calcularItem } from '@shared/motor/item'
import type { ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Cadastro, Componente, Config, Material, Produto, RegraQtd, TipoMaterial } from '@shared/motor/tipos'
import { CampoMedida } from '../CampoMedida'
import { useAviso } from '../aviso'
import { Confirmar, Dialogo, Selo } from '../ui'

type TipoRegra = RegraQtd['tipo']

/** Rascunho de um componente: todos os parâmetros ficam como campos; o que não se aplica à regra é ignorado. */
interface CompR {
  materialId: number; tipo: TipoRegra
  qtd: number | null; faces: number | null; sobra: number | null; travessa: number | null
  margem: number | null; espaco: number | null; sangria: number | null; arredondar: number | null
}
interface FaixaR { ate: number | null; pct: number | null }
interface Rascunho {
  id: number; nome: string; categoria: string; origem: 'terceirizado' | 'propria'
  pedeMedida: boolean; larg: number | null; alt: number | null
  comps: CompR[]; acabs: number[]; mo: number | null; faixas: FaixaR[]
  entrada: number | null; prazo: number | null; instalacao: boolean; modelo: string
  ativo: boolean; favorito: boolean; estimado: boolean
}

export const PRODUTO_VAZIO: Produto = {
  id: 0, nome: '', categoria: '', origem: 'propria', pedeMedida: true, larguraPadraoCm: null, alturaPadraoCm: null,
  componentes: [], acabamentos: [], maoDeObraPct: 100, faixas: [], entradaPct: 50, prazoDias: 3, temInstalacao: false,
  descricaoModelo: '{produto} {medida} {acabamentos}', ativo: true, favorito: false, estimado: false,
}

const NOMES_REGRA: Record<TipoRegra, string> = {
  fixa: 'Quantidade fixa por peça', area: 'Área (largura × altura)', perimetro: 'Contorno', estrutura: 'Estrutura com travessas',
  encaixe: 'Encaixe', folhas: 'Por folha usada', lote: 'Lote escolhido',
}
/** Regras que o motor sabe calcular para cada tipo de material (a primeira é a padrão). */
const REGRAS_POR_TIPO: Record<TipoMaterial, TipoRegra[]> = {
  bobina: ['encaixe', 'perimetro', 'estrutura'], chapa: ['encaixe'], folha: ['encaixe', 'folhas'],
  barra: ['estrutura', 'perimetro', 'fixa'], unidade: ['fixa', 'folhas', 'estrutura', 'perimetro'], area: ['area'], lote: ['lote'],
}
const TIPOS_TERCEIRIZADO: TipoMaterial[] = ['area', 'unidade', 'lote']

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')

function novoComp(materialId: number, tipo: TipoRegra): CompR {
  return { materialId, tipo, qtd: 1, faces: 1, sobra: 0, travessa: 100, margem: 0, espaco: 0, sangria: 0, arredondar: null }
}
/** Regra implícita do produto terceirizado, conforme o tipo do material. */
function implicita(m: Material): CompR {
  return novoComp(m.id, m.tipo === 'area' ? 'area' : m.tipo === 'lote' ? 'lote' : 'fixa')
}
function doComponente(c: Componente): CompR {
  const r = c.regra
  const b = novoComp(c.materialId, r.tipo)
  b.arredondar = c.arredondarCm
  if (r.tipo === 'fixa') b.qtd = r.qtd
  if (r.tipo === 'area') { b.faces = r.faces; b.sobra = r.sobraCm }
  if (r.tipo === 'perimetro') b.faces = r.faces
  if (r.tipo === 'estrutura') b.travessa = r.travessaCadaCm
  if (r.tipo === 'encaixe') { b.margem = r.margemCm; b.espaco = r.espacoCm; b.sangria = r.sangriaCm }
  return b
}
function doProduto(p: Produto): Rascunho {
  return {
    id: p.id, nome: p.nome, categoria: p.categoria, origem: p.origem, pedeMedida: p.pedeMedida,
    larg: p.larguraPadraoCm, alt: p.alturaPadraoCm, comps: p.componentes.map(doComponente), acabs: [...p.acabamentos],
    mo: p.maoDeObraPct, faixas: p.faixas.map((f) => ({ ate: f.ateQtd, pct: f.maoDeObraPct })),
    entrada: p.entradaPct, prazo: p.prazoDias, instalacao: p.temInstalacao, modelo: p.descricaoModelo,
    ativo: p.ativo, favorito: p.favorito, estimado: p.estimado,
  }
}

/** Regra do rascunho; `estrito` devolve null se faltar algum parâmetro, senão assume 0. */
function paraRegra(c: CompR, estrito: boolean): RegraQtd | null {
  const v = (n: number | null): number | null => (n === null ? (estrito ? null : 0) : n)
  const faltou = (...ns: (number | null)[]): boolean => ns.some((n) => v(n) === null)
  switch (c.tipo) {
    case 'fixa': return faltou(c.qtd) ? null : { tipo: 'fixa', qtd: v(c.qtd) as number }
    case 'area': return faltou(c.faces, c.sobra) ? null : { tipo: 'area', faces: v(c.faces) as number, sobraCm: v(c.sobra) as number }
    case 'perimetro': return faltou(c.faces) ? null : { tipo: 'perimetro', faces: v(c.faces) as number }
    case 'estrutura': return faltou(c.travessa) ? null : { tipo: 'estrutura', travessaCadaCm: v(c.travessa) as number }
    case 'encaixe':
      return faltou(c.margem, c.espaco, c.sangria) ? null
        : { tipo: 'encaixe', margemCm: v(c.margem) as number, espacoCm: v(c.espaco) as number, sangriaCm: v(c.sangria) as number }
    case 'folhas': return { tipo: 'folhas' }
    case 'lote': return { tipo: 'lote' }
  }
}

/** Frase em português da regra de um componente, ex.: "Lona brilho: largura × altura × 2 faces + 10 cm de sobra". */
export function descreverRegra(regra: RegraQtd, arredondarCm: number | null, material: Material | undefined): string {
  const nome = material?.nome ?? 'Material'
  const faces = (n: number): string => `${num(n)} ${n === 1 ? 'face' : 'faces'}`
  let t: string
  switch (regra.tipo) {
    case 'fixa': t = `${num(regra.qtd)} por peça`; break
    case 'area': t = `largura × altura × ${faces(regra.faces)}${regra.sobraCm > 0 ? ` + ${num(regra.sobraCm)} cm de sobra` : ''}`; break
    case 'perimetro': t = `contorno × ${faces(regra.faces)}`; break
    case 'estrutura': t = `contorno + travessas a cada ${num(regra.travessaCadaCm)} cm`; break
    case 'encaixe':
      if (material?.tipo === 'folha') t = `encaixe na folha (margem ${num(regra.margemCm)} cm, espaço ${num(regra.espacoCm)} cm${regra.sangriaCm > 0 ? `, sangria ${num(regra.sangriaCm)} cm` : ''})`
      else if (material?.tipo === 'chapa') t = 'encaixe na chapa'
      else t = `encaixe na bobina (espaço ${num(regra.espacoCm)} cm)`
      break
    case 'folhas': t = '1 por folha usada'; break
    case 'lote': t = 'lote escolhido no orçamento'; break
  }
  if ((regra.tipo === 'perimetro' || regra.tipo === 'estrutura') && arredondarCm !== null && arredondarCm > 0) {
    t += `, arredondado para cima a cada ${num(arredondarCm)} cm`
  }
  return `${nome}: ${t}`
}

function ordenar(f: FaixaR[]): FaixaR[] {
  return [...f].sort((a, b) => (a.ate ?? Infinity) - (b.ate ?? Infinity))
}

/** Rascunho → Produto. Estrito (ao salvar) acusa o que falta; solto (prévia) assume 0 e ignora componentes sem material. */
function montar(r: Rascunho, estrito: boolean): { produto: Produto } | { erro: string } {
  if (estrito) {
    if (!r.nome.trim()) return { erro: 'Informe o nome do produto.' }
    if (!r.categoria.trim()) return { erro: 'Escolha a categoria.' }
    if (r.comps.length === 0 || r.comps.some((c) => c.materialId === 0)) {
      return { erro: r.origem === 'terceirizado' ? 'Escolha o material do fornecedor.' : 'Escolha o material de cada componente (ou remova os vazios).' }
    }
    if (r.mo === null) return { erro: 'Informe o % de mão de obra.' }
    if (r.faixas.some((f) => f.pct === null)) return { erro: 'Preencha o % de cada faixa de quantidade.' }
  }
  const componentes: Componente[] = []
  for (const c of r.comps) {
    if (c.materialId === 0) continue
    const regra = paraRegra(c, estrito)
    if (!regra) return { erro: 'Preencha os parâmetros da regra de cada componente.' }
    componentes.push({ materialId: c.materialId, regra, arredondarCm: c.tipo === 'perimetro' || c.tipo === 'estrutura' ? c.arredondar : null })
  }
  const faixas = ordenar(r.faixas.filter((f) => f.pct !== null)).map((f) => ({ ateQtd: f.ate, maoDeObraPct: f.pct as number }))
  return {
    produto: {
      id: r.id, nome: r.nome.trim(), categoria: r.categoria.trim(), origem: r.origem, pedeMedida: r.pedeMedida,
      larguraPadraoCm: r.larg, alturaPadraoCm: r.alt, componentes, acabamentos: r.acabs, maoDeObraPct: r.mo ?? 0, faixas,
      entradaPct: r.entrada ?? 0, prazoDias: r.prazo ?? 0, temInstalacao: r.instalacao, descricaoModelo: r.modelo,
      ativo: r.ativo, favorito: r.favorito, estimado: r.estimado,
    },
  }
}

const ID_TEMP = -1

function vazio(): ItemCalculado {
  return {
    linhas: [], material: 0, maoDeObraPct: 0, maoDeObra: 0, instalacao: 0, arte: 0, precoCalculado: null, total: null, unitario: null,
    ajustadoManualmente: false, descricao: '', encaixe: null, avisos: [], sugestaoQtd: null,
  }
}

function Previa({ r, materiais, acabamentos, produtos, config }: {
  r: Rascunho; materiais: Material[]; acabamentos: Acabamento[]; produtos: Produto[]; config: Config
}): React.JSX.Element {
  const [qtd, setQtd] = useState<number | null>(1)
  const [loteSel, setLoteSel] = useState<number | null>(null)
  const [res, setRes] = useState<ItemCalculado | null>(null)

  const matLote = useMemo(() => {
    for (const c of r.comps) {
      if (c.tipo !== 'lote') continue
      const m = materiais.find((x) => x.id === c.materialId)
      if (m) return m
    }
    return null
  }, [r.comps, materiais])
  const lotes = matLote?.lotes ?? []
  const loteQtd = matLote ? (lotes.some((l) => l.quantidade === loteSel) ? loteSel : lotes[0]?.quantidade ?? null) : null

  useEffect(() => {
    const t = setTimeout(() => {
      const m = montar(r, false)
      if (!('produto' in m)) { setRes(null); return }
      const id = r.id || ID_TEMP
      const cad: Cadastro = {
        materiais: new Map(materiais.map((x) => [x.id, x])),
        acabamentos: new Map(acabamentos.map((x) => [x.id, x])),
        produtos: new Map([...produtos.filter((p) => p.id !== id).map((p) => [p.id, p] as [number, Produto]), [id, { ...m.produto, id }]]),
        config,
      }
      const e: ItemEntrada = {
        produtoId: id, quantidade: matLote ? null : qtd, larguraCm: r.larg, alturaCm: r.alt, loteQtd,
        acabamentos: [], instalacao: 0, arte: 0, maoDeObraPct: null, precoAlvo: null, precoManual: null,
        cobrarChapaInteira: false, descricaoLivre: null,
      }
      try { setRes(calcularItem(e, cad)) } catch (err) { setRes({ ...vazio(), avisos: [err instanceof Error ? err.message : String(err)] }) }
    }, 120)
    return () => clearTimeout(t)
  }, [r, materiais, acabamentos, produtos, config, qtd, matLote, loteQtd])

  const medida = r.larg !== null && r.alt !== null ? `${num(r.larg)} × ${num(r.alt)} cm` : 'não definida'
  return (
    <aside className="previa" role="region" aria-label="Prévia">
      <h3>Prévia</h3>
      <div className="sub" style={{ marginTop: 0 }}>
        {matLote ? 'Primeiro lote do material' : r.pedeMedida ? `Medida padrão: ${medida}` : 'Produto sem medida'}
      </div>
      {matLote
        ? (
          <div className="campo">
            <label htmlFor="pv-lote">Lote</label>
            <select id="pv-lote" value={loteQtd ?? ''} onChange={(e) => setLoteSel(Number(e.target.value))}>
              {lotes.map((l) => <option key={l.quantidade} value={l.quantidade}>{num(l.quantidade)} un.</option>)}
            </select>
          </div>
        )
        : <CampoMedida rotulo="Quantidade da prévia" valor={qtd} onChange={setQtd} />}
      <div className="precobox">
        <div className="grande" data-testid="previa-total">{res?.total != null ? formatarReais(res.total) : '—'}</div>
        <div className="linha"><span>por unidade</span><span data-testid="previa-unitario">{res?.unitario != null ? formatarReais(res.unitario) : '—'}</span></div>
        <div className="linha"><span>Material</span><span data-testid="previa-material">{res ? formatarReais(res.material) : '—'}</span></div>
        <div className="linha"><span>Mão de obra{res ? ` (${num(res.maoDeObraPct)}%)` : ''}</span><span data-testid="previa-mo">{res?.total != null ? formatarReais(res.maoDeObra) : '—'}</span></div>
      </div>
      {res && res.avisos.map((a) => <div key={a} className="aviso" role="note">{a}</div>)}
      {res?.descricao && <div className="sub">{res.descricao}</div>}
    </aside>
  )
}

export function ProdutoEditor({ produto, categorias, materiais, acabamentos, produtos, config, aoSalvar, aoFechar }: {
  produto: Produto; categorias: string[]; materiais: Material[]; acabamentos: Acabamento[]; produtos: Produto[]; config: Config
  /** Chamado após gravar ou desativar (recarrega a lista e fecha). */
  aoSalvar: () => Promise<void>
  aoFechar: () => void
}): React.JSX.Element {
  const { chamar, tentar } = useAviso()
  const [r, setR] = useState<Rascunho>(() => doProduto(produto))
  const [tentou, setTentou] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const existente = produto.id !== 0
  const set = (p: Partial<Rascunho>): void => setR((x) => ({ ...x, ...p }))
  const porId = useMemo(() => new Map(materiais.map((m) => [m.id, m])), [materiais])
  const montado = montar(r, true)

  const categoriasOpc = categorias.includes(r.categoria) || r.categoria === '' ? categorias : [...categorias, r.categoria]
  const ativos = (tipos?: TipoMaterial[]): Material[] =>
    materiais.filter((m) => (m.ativo || r.comps.some((c) => c.materialId === m.id)) && (!tipos || tipos.includes(m.tipo)))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const setComp = (i: number, p: Partial<CompR>): void => set({ comps: r.comps.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  function escolherMaterial(i: number, materialId: number): void {
    const m = porId.get(materialId)
    if (!m) return
    const permitidas = REGRAS_POR_TIPO[m.tipo]
    const atual = r.comps[i]
    set({ comps: r.comps.map((c, j) => (j === i ? (permitidas.includes(atual.tipo) ? { ...atual, materialId } : novoComp(materialId, permitidas[0])) : c)) })
  }
  function escolherRegra(i: number, tipo: TipoRegra): void {
    set({ comps: r.comps.map((c, j) => (j === i ? { ...novoComp(c.materialId, tipo), arredondar: c.arredondar } : c)) })
  }
  function mudarOrigem(origem: 'terceirizado' | 'propria'): void {
    if (origem === r.origem) return
    if (origem === 'propria') { set({ origem }); return }
    const m = r.comps[0] ? porId.get(r.comps[0].materialId) : undefined
    set({ origem, comps: [m && TIPOS_TERCEIRIZADO.includes(m.tipo) ? implicita(m) : novoComp(0, 'fixa')] })
  }
  function escolherFornecedor(materialId: number): void {
    const m = porId.get(materialId)
    set({ comps: [m ? implicita(m) : novoComp(0, 'fixa')] })
  }
  const setFaixa = (i: number, p: Partial<FaixaR>): void => set({ faixas: r.faixas.map((f, j) => (j === i ? { ...f, ...p } : f)) })
  const alternarAcab = (id: number): void => set({ acabs: r.acabs.includes(id) ? r.acabs.filter((x) => x !== id) : [...r.acabs, id] })

  async function salvar(): Promise<void> {
    setTentou(true)
    if (!('produto' in montado)) return
    const id = await chamar(window.api.salvarProduto(montado.produto))
    if (id !== undefined) await aoSalvar()
  }
  async function desativar(): Promise<void> {
    setConfirmando(false)
    if (await tentar(window.api.desativarProduto(produto.id))) await aoSalvar()
  }

  const acabsLista = acabamentos.filter((a) => a.ativo || r.acabs.includes(a.id))
  const unico = r.comps[0]
  const matUnico = unico ? porId.get(unico.materialId) : undefined

  return (
    <>
      <Dialogo
        titulo={existente ? 'Editar produto' : 'Novo produto'} onFechar={aoFechar} larga
        rodape={<>
          {existente && produto.ativo && <button type="button" className="btn" onClick={() => setConfirmando(true)}>Desativar</button>}
          <span className="espaco" />
          <button type="button" className="btn" onClick={aoFechar}>Cancelar</button>
          <button type="button" className="btn prim" onClick={() => void salvar()}>Salvar</button>
        </>}
      >
        <div className="editor-grade">
          <div className="forma">
            <div className="grade2">
              <div className="campo">
                <label htmlFor="pr-nome">Nome</label>
                <input id="pr-nome" type="text" value={r.nome} autoFocus onChange={(e) => set({ nome: e.target.value })} />
              </div>
              <div className="campo">
                <label htmlFor="pr-cat">Categoria</label>
                <select id="pr-cat" value={r.categoria} onChange={(e) => set({ categoria: e.target.value })}>
                  <option value="">Escolha…</option>
                  {categoriasOpc.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div className="campo">
              <span className="rot">Origem</span>
              <div className="seg" role="group" aria-label="Origem">
                <button type="button" aria-pressed={r.origem === 'terceirizado'} onClick={() => mudarOrigem('terceirizado')}>Terceirizado</button>
                <button type="button" aria-pressed={r.origem === 'propria'} onClick={() => mudarOrigem('propria')}>Própria</button>
              </div>
            </div>

            {r.origem === 'terceirizado'
              ? (
                <div className="secao">
                  <div className="campo">
                    <label htmlFor="pr-forn">Material do fornecedor</label>
                    <select id="pr-forn" value={unico?.materialId ?? 0} onChange={(e) => escolherFornecedor(Number(e.target.value))}>
                      <option value={0}>Escolha o material…</option>
                      {ativos(TIPOS_TERCEIRIZADO).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
                    </select>
                  </div>
                  {unico && matUnico && <div className="sub">{descreverRegra(paraRegra(unico, false) as RegraQtd, null, matUnico)}</div>}
                </div>
              )
              : (
                <div className="secao">
                  <span className="lbl">Componentes</span>
                  <ul className="comps" aria-label="Componentes">
                    {r.comps.map((c, i) => {
                      const m = porId.get(c.materialId)
                      const permitidas = m ? REGRAS_POR_TIPO[m.tipo] : []
                      const arred = c.tipo === 'perimetro' || c.tipo === 'estrutura'
                      return (
                        <li key={i}>
                          <div className="lin">
                            <div className="campo" style={{ flex: '2 1 200px' }}>
                              <label htmlFor={`pr-m${i}`}>Material</label>
                              <select id={`pr-m${i}`} value={c.materialId} onChange={(e) => escolherMaterial(i, Number(e.target.value))}>
                                <option value={0}>Escolha o material…</option>
                                {ativos().map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                              </select>
                            </div>
                            <div className="campo">
                              <label htmlFor={`pr-r${i}`}>Regra</label>
                              <select id={`pr-r${i}`} value={c.tipo} disabled={!m} onChange={(e) => escolherRegra(i, e.target.value as TipoRegra)}>
                                {permitidas.map((t) => <option key={t} value={t}>{NOMES_REGRA[t]}</option>)}
                                {m && !permitidas.includes(c.tipo) && <option value={c.tipo}>{NOMES_REGRA[c.tipo]}</option>}
                              </select>
                            </div>
                            <button type="button" className="btn peq" aria-label={`Remover componente ${i + 1}`} onClick={() => set({ comps: r.comps.filter((_, j) => j !== i) })}><Trash2 /></button>
                          </div>
                          <div className="lin">
                            {c.tipo === 'fixa' && <div className="campo peq"><CampoMedida rotulo="Quantidade por peça" valor={c.qtd} onChange={(v) => setComp(i, { qtd: v })} /></div>}
                            {(c.tipo === 'area' || c.tipo === 'perimetro') && <div className="campo peq"><CampoMedida rotulo="Faces" valor={c.faces} onChange={(v) => setComp(i, { faces: v })} /></div>}
                            {c.tipo === 'area' && <div className="campo peq"><CampoMedida rotulo="Sobra por lado" sufixo="cm" valor={c.sobra} onChange={(v) => setComp(i, { sobra: v })} /></div>}
                            {c.tipo === 'estrutura' && <div className="campo peq"><CampoMedida rotulo="Travessa a cada" sufixo="cm" valor={c.travessa} onChange={(v) => setComp(i, { travessa: v })} /></div>}
                            {c.tipo === 'encaixe' && m?.tipo === 'folha' && <div className="campo peq"><CampoMedida rotulo="Margem" sufixo="cm" valor={c.margem} onChange={(v) => setComp(i, { margem: v })} /></div>}
                            {c.tipo === 'encaixe' && (m?.tipo === 'folha' || m?.tipo === 'bobina') && <div className="campo peq"><CampoMedida rotulo="Espaço entre peças" sufixo="cm" valor={c.espaco} onChange={(v) => setComp(i, { espaco: v })} /></div>}
                            {c.tipo === 'encaixe' && m?.tipo === 'folha' && <div className="campo peq"><CampoMedida rotulo="Sangria" sufixo="cm" valor={c.sangria} onChange={(v) => setComp(i, { sangria: v })} /></div>}
                            {arred && <div className="campo peq"><CampoMedida rotulo="Arredondar p/ cima a cada" sufixo="cm" valor={c.arredondar} onChange={(v) => setComp(i, { arredondar: v })} /></div>}
                          </div>
                          {m && <div className="frase-regra">{descreverRegra(paraRegra(c, false) as RegraQtd, arred ? c.arredondar : null, m)}</div>}
                        </li>
                      )
                    })}
                  </ul>
                  <div><button type="button" className="btn peq" onClick={() => set({ comps: [...r.comps, novoComp(0, 'fixa')] })}><Plus /> Adicionar componente</button></div>
                </div>
              )}

            <div className="grade3">
              <CampoMedida rotulo="Mão de obra (%)" sufixo="%" valor={r.mo} onChange={(v) => set({ mo: v })} />
              <CampoMedida rotulo="Entrada (%)" sufixo="%" valor={r.entrada} onChange={(v) => set({ entrada: v })} />
              <CampoMedida rotulo="Prazo (dias)" valor={r.prazo} onChange={(v) => set({ prazo: v })} />
            </div>

            <div className="secao">
              <span className="lbl">Faixas de quantidade</span>
              <table>
                <thead><tr><th>Até (qtd)</th><th>Mão de obra (%)</th><th /></tr></thead>
                <tbody onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) set({ faixas: ordenar(r.faixas) }) }}>
                  {r.faixas.map((f, i) => (
                    <tr key={i}>
                      <td><CampoMedida rotulo={`Faixa ${i + 1}: até (qtd)`} semRotuloVisivel valor={f.ate} onChange={(v) => setFaixa(i, { ate: v })} /></td>
                      <td><CampoMedida rotulo={`Faixa ${i + 1}: mão de obra`} semRotuloVisivel sufixo="%" valor={f.pct} onChange={(v) => setFaixa(i, { pct: v })} /></td>
                      <td className="n"><button type="button" className="btn peq" aria-label={`Remover faixa ${i + 1}`} onClick={() => set({ faixas: r.faixas.filter((_, j) => j !== i) })}><Trash2 /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="sub">Deixe o &quot;até&quot; em branco para valer sem limite. Sem faixas, vale o % de mão de obra do produto.</div>
              <div><button type="button" className="btn peq" onClick={() => set({ faixas: [...r.faixas, { ate: null, pct: null }] })}><Plus /> Adicionar faixa</button></div>
            </div>

            <div className="secao">
              <label className="chk"><input type="checkbox" checked={r.pedeMedida} onChange={(e) => set({ pedeMedida: e.target.checked })} /> Pede medida (largura × altura)</label>
              {r.pedeMedida && (
                <div className="grade2">
                  <CampoMedida rotulo="Largura padrão (cm)" sufixo="cm" valor={r.larg} onChange={(v) => set({ larg: v })} />
                  <CampoMedida rotulo="Altura padrão (cm)" sufixo="cm" valor={r.alt} onChange={(v) => set({ alt: v })} />
                </div>
              )}
              <label className="chk"><input type="checkbox" checked={r.instalacao} onChange={(e) => set({ instalacao: e.target.checked })} /> Tem instalação</label>
            </div>

            <div className="secao">
              <span className="lbl">Acabamentos disponíveis</span>
              {acabsLista.length === 0
                ? <div className="sub">Nenhum acabamento cadastrado.</div>
                : (
                  <div className="acabs">
                    {acabsLista.map((a) => (
                      <label key={a.id} className="chk"><input type="checkbox" checked={r.acabs.includes(a.id)} onChange={() => alternarAcab(a.id)} /> {a.nome}</label>
                    ))}
                  </div>
                )}
            </div>

            <div className="campo">
              <label htmlFor="pr-modelo">Modelo da descrição</label>
              <input id="pr-modelo" type="text" value={r.modelo} onChange={(e) => set({ modelo: e.target.value })} />
              <div className="sub">Use {'{qtd}'} {'{produto}'} {'{medida}'} {'{acabamentos}'}</div>
            </div>

            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
              <label className="chk"><input type="checkbox" checked={r.estimado} onChange={(e) => set({ estimado: e.target.checked })} /> Valor estimado — conferir <Selo /></label>
              {existente && !r.ativo && <label className="chk"><input type="checkbox" checked={r.ativo} onChange={(e) => set({ ativo: e.target.checked })} /> Ativo</label>}
            </div>
            {tentou && 'erro' in montado && <div className="aviso" role="note">{montado.erro}</div>}
          </div>

          <Previa r={r} materiais={materiais} acabamentos={acabamentos} produtos={produtos} config={config} />
        </div>
      </Dialogo>
      {confirmando && (
        <Confirmar titulo="Desativar produto" texto={`Desativar "${produto.nome}"? Ele some da lista, mas os orçamentos já feitos continuam intactos.`}
          rotuloSim="Sim, desativar" onSim={() => void desativar()} onNao={() => setConfirmando(false)} />
      )}
    </>
  )
}
