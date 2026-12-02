import { arredondarPreco, formatarNumero } from '../dinheiro'
import { custoComponentes } from './componentes'
import type { LinhaCusto, ResultadoComponentes } from './componentes'
import type { EncaixeFolha, Peca } from './encaixe'
import type { Acabamento, Cadastro, Centavos, Lote, Produto } from './tipos'

/** Material feito fora por um fornecedor; o nome fica gravado junto para o relatório não perder o nome se o fornecedor mudar. */
export interface Terceirizado { fornecedorId: number; fornecedorNome: string; custo: Centavos }
export interface AcabamentoEscolhido { acabamentoId: number; quantidade: number | null }   // null = sugestão automática
// Nomes internos (banco e JSON gravado): maoDeObraPct / maoDeObra = LUCRO (% e R$ sobre o material).
// A "Mão de obra" que aparece na tela é o maoDeObraValor, em R$, digitado no item.
export interface ItemEntrada {
  produtoId: number | null
  quantidade: number | null; larguraCm: number | null; alturaCm: number | null; loteQtd: number | null
  acabamentos: AcabamentoEscolhido[]; instalacao: Centavos; arte: Centavos
  maoDeObraPct: number | null
  precoAlvo: Centavos | null
  precoManual: Centavos | null
  cobrarChapaInteira: boolean; descricaoLivre: string | null
  /** Cobra barras inteiras (1 e 1/3 → 2). Ausente nos orçamentos antigos = fração. */
  cobrarBarraInteira?: boolean
  /** Mão de obra em R$: fixo como instalação e arte, mas fica com os donos (conta como lucro). Ausente nos antigos = 0. */
  maoDeObraValor?: Centavos
  /**
   * Material terceirizado (ausente/null = não tem). Produto: o custo entra como material (o Lucro % incide por cima).
   * Item avulso: com precoManual = modo "Valor total" (lucro = total − custo); com precoManual null = modo "Lucro %"
   * (total = custo × (1 + maoDeObraPct/100), arredondado; maoDeObraPct null = 100).
   */
  terceirizado?: Terceirizado | null
}
export interface ItemCalculado {
  linhas: LinhaCusto[]; material: Centavos; maoDeObraPct: number; maoDeObra: Centavos
  instalacao: Centavos; arte: Centavos
  /** Mão de obra em R$ (ausente nos orçamentos gravados antes dela = 0). */
  maoDeObraValor?: Centavos
  /** Só quando o item tem material terceirizado (o custo já está em material e numa linha própria). */
  terceirizado?: Terceirizado
  precoCalculado: Centavos | null; total: Centavos | null; unitario: Centavos | null
  ajustadoManualmente: boolean; descricao: string; encaixe: ResultadoComponentes['encaixe']; avisos: string[]; sugestaoQtd: number | null
}

function linhaTerceirizado(t: Terceirizado): LinhaCusto {
  return { rotulo: `Terceirizado · ${t.fornecedorNome}`, materialId: null, quantidade: 1, unidade: 'un', custo: t.custo, terceirizado: true }
}

function faixasOrdenadas(p: Produto) {
  return [...p.faixas].sort((a, b) => (a.ateQtd ?? Infinity) - (b.ateQtd ?? Infinity))
}
function indiceFaixa(p: Produto, qtd: number): number {
  return faixasOrdenadas(p).findIndex((f) => f.ateQtd === null || qtd <= f.ateQtd)
}

/** % de mão de obra: lote (se tiver %) › faixa da quantidade › produto. */
export function pctDaFaixa(p: Produto, qtd: number, loteQtd: number | null, lote: Lote | null): number {
  if (lote && lote.maoDeObraPct !== null && (loteQtd === null || lote.quantidade === loteQtd)) return lote.maoDeObraPct
  const i = indiceFaixa(p, qtd)
  return i >= 0 ? faixasOrdenadas(p)[i].maoDeObraPct : p.maoDeObraPct
}

function loteDoProduto(p: Produto, loteQtd: number | null, cad: Cadastro): Lote | null {
  if (loteQtd === null) return null
  for (const c of p.componentes) {
    if (c.regra.tipo !== 'lote') continue
    const l = cad.materiais.get(c.materialId)?.lotes.find((x) => x.quantidade === loteQtd)
    if (l) return l
  }
  return null
}

/** 1.5 -> "1,5"; 60 -> "60". */
function num(n: number): string {
  return formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')
}

/**
 * Quantidade sugerida de um acabamento, por peça (fonte única: motor e formulário).
 * unidade: ceil(contorno / sugestaoCadaCm), ou 1 sem medida ou sem sugestão; metro_largura: 2 (lados);
 * contorno, fixo e por folha não têm quantidade editável: null.
 */
export function sugestaoAcabamento(a: Acabamento, medida: Peca | null): number | null {
  if (a.cobranca === 'metro_largura') return 2
  if (a.cobranca !== 'unidade') return null
  if (!medida || !a.sugestaoCadaCm || a.sugestaoCadaCm <= 0) return 1
  return Math.ceil((2 * (medida.l + medida.a)) / a.sugestaoCadaCm - 1e-9)
}

interface Nucleo {
  linhas: LinhaCusto[]; faltouMedida: boolean; materialBruto: number; encaixe: ResultadoComponentes['encaixe']; avisos: string[]
  pct: number; deFaixa: boolean; totalFormula: Centavos; nomesAcab: string[]
}

function nucleo(e: ItemEntrada, p: Produto, cad: Cadastro, qtd: number, medida: Peca | null): Nucleo {
  const r = custoComponentes(p, medida, qtd, e.loteQtd, cad, e.cobrarChapaInteira, e.cobrarBarraInteira === true)
  const linhas = [...r.linhas]
  const avisos = [...r.avisos]
  let material = r.material
  const nomes: string[] = []
  const per = medida ? 2 * (medida.l + medida.a) : 0
  for (const esc of e.acabamentos) {
    const ac = cad.acabamentos.get(esc.acabamentoId)
    if (!ac) { avisos.push(`Acabamento ${esc.acabamentoId} não encontrado`); continue }
    if (!ac.ativo) avisos.push(`Acabamento inativo: ${ac.nome}`)
    nomes.push(ac.nome)
    let q = 0
    let un = 'un'
    if (ac.cobranca === 'unidade') {
      q = (esc.quantidade ?? (sugestaoAcabamento(ac, medida) as number)) * qtd
    } else if (ac.cobranca === 'metro_largura') {
      q = medida ? (medida.l / 100) * (esc.quantidade ?? (sugestaoAcabamento(ac, medida) as number)) * qtd : 0
      un = 'm'
    } else if (ac.cobranca === 'metro_contorno') {
      q = (per / 100) * qtd
      un = 'm'
    } else if (ac.cobranca === 'fixo') {
      q = qtd
    } else {
      un = 'folha'
      if (r.encaixe?.tipo === 'folha') q = (r.encaixe.resultado as EncaixeFolha).folhas
      else avisos.push(`Acabamento ${ac.nome} (por folha) exige encaixe em folha`)
    }
    const custo = q * ac.custo
    linhas.push({ rotulo: ac.nome, materialId: null, quantidade: q, unidade: un, custo })
    material += custo
  }
  if (e.terceirizado) { linhas.push(linhaTerceirizado(e.terceirizado)); material += e.terceirizado.custo }
  const lote = loteDoProduto(p, e.loteQtd, cad)
  let pct: number
  let deFaixa = false
  if (e.maoDeObraPct !== null) pct = e.maoDeObraPct
  else if (lote && lote.maoDeObraPct !== null) pct = lote.maoDeObraPct
  else { pct = pctDaFaixa(p, qtd, e.loteQtd, null); deFaixa = p.faixas.length > 0 }
  const totalFormula = arredondarPreco(Math.round(material * (1 + pct / 100)) + (e.maoDeObraValor ?? 0) + e.instalacao + e.arte, cad.config.passoArredondamento)
  return { linhas, faltouMedida: r.faltouMedida, materialBruto: material, encaixe: r.encaixe, avisos, pct, deFaixa, totalFormula, nomesAcab: nomes }
}

function descricaoDe(p: Produto, qtd: number, medida: Peca | null, acab: string[]): string {
  const modelo = p.descricaoModelo.trim() === '' ? '{produto} {medida} {acabamentos}' : p.descricaoModelo
  const med = medida ? `${num(medida.l)}x${num(medida.a)}cm` : ''
  return modelo
    .replace(/\{qtd\}/g, num(qtd)).replace(/\{produto\}/g, p.nome)
    .replace(/\{medida\}/g, med).replace(/\{acabamentos\}/g, acab.join(', '))
    .replace(/\s{2,}/g, ' ').trim()
}

export function calcularItem(e: ItemEntrada, cad: Cadastro): ItemCalculado {
  const base: ItemCalculado = {
    linhas: [], material: 0, maoDeObraPct: 0, maoDeObra: 0, instalacao: e.instalacao, arte: e.arte, maoDeObraValor: 0,
    precoCalculado: null, total: null, unitario: null, ajustadoManualmente: false, descricao: '',
    encaixe: null, avisos: [], sugestaoQtd: null,
  }

  // Item livre
  if (e.produtoId === null) {
    const q = e.quantidade ?? 1
    base.descricao = e.descricaoLivre ?? ''
    if (!(q > 0)) { base.avisos.push('Informe a quantidade'); return base }
    const t = e.terceirizado ?? null
    if (e.precoManual === null && t === null) { base.avisos.push('Informe o valor'); return base }
    if (e.precoManual === null && !(t!.custo > 0)) { base.avisos.push('Informe quanto o fornecedor cobrou'); return base }
    const custo = t?.custo ?? 0
    const pct = e.maoDeObraPct ?? 100
    const total = e.precoManual ?? arredondarPreco(Math.round(custo * (1 + pct / 100)), cad.config.passoArredondamento)
    if (t) {
      base.terceirizado = t
      base.linhas = [linhaTerceirizado(t)]
      base.material = custo
      base.maoDeObraPct = e.precoManual === null ? pct : custo > 0 ? Math.round((total / custo - 1) * 1000) / 10 : 0
    }
    if (e.precoManual === null) base.precoCalculado = total
    base.total = total
    base.maoDeObra = total - custo
    base.unitario = Math.round(total / q)
    base.ajustadoManualmente = e.precoManual !== null
    return base
  }

  const p = cad.produtos.get(e.produtoId)
  if (!p) { base.avisos.push(`Produto ${e.produtoId} não encontrado`); return base }
  const temLote = p.componentes.some((c) => c.regra.tipo === 'lote')
  if (temLote && e.loteQtd === null) { base.avisos.push('Escolha o lote'); return base }
  const qtd = temLote ? e.loteQtd : e.quantidade
  if (qtd === null || !(qtd > 0) || !Number.isFinite(qtd)) { base.avisos.push('Informe a quantidade'); return base }
  const medidaOk = e.larguraCm !== null && e.alturaCm !== null && e.larguraCm > 0 && e.alturaCm > 0
  const medida: Peca | null = medidaOk ? { l: e.larguraCm as number, a: e.alturaCm as number } : null

  const n = nucleo(e, p, cad, qtd, medida)
  const avisos = n.avisos
  let invalido = false
  if ((p.pedeMedida && !medida) || (n.faltouMedida && !medida)) {
    invalido = true
    if (!avisos.includes('Informe largura e altura')) avisos.push('Informe largura e altura')
  }
  if (avisos.some((a) => a.includes('Não cabe'))) invalido = true

  const folha = n.encaixe?.tipo === 'folha' ? (n.encaixe.resultado as EncaixeFolha) : null
  const sugestaoQtd = folha && folha.folhas * folha.porFolha > qtd ? folha.folhas * folha.porFolha : null

  const out: ItemCalculado = {
    ...base, linhas: n.linhas, avisos, encaixe: n.encaixe, sugestaoQtd,
    material: Math.round(n.materialBruto), maoDeObraPct: n.pct, maoDeObraValor: e.maoDeObraValor ?? 0,
    descricao: descricaoDe(p, qtd, medida, n.nomesAcab),
    ...(e.terceirizado ? { terceirizado: e.terceirizado } : {}),
  }
  if (invalido) return out

  // Faixas sem salto para baixo.
  let totalFormula = n.totalFormula
  if (n.deFaixa) {
    const i = indiceFaixa(p, qtd)
    const f = faixasOrdenadas(p)
    const anteriorQtd = i > 0 ? f[i - 1].ateQtd : null
    if (anteriorQtd !== null) totalFormula = Math.max(totalFormula, nucleo(e, p, cad, anteriorQtd, medida).totalFormula)
  }
  out.precoCalculado = totalFormula
  const fixos = (e.maoDeObraValor ?? 0) + e.instalacao + e.arte
  let total = totalFormula
  const alvo = e.precoManual ?? e.precoAlvo
  if (e.precoManual !== null) out.ajustadoManualmente = true
  if (alvo !== null) {
    total = alvo
    if (n.materialBruto > 0) {
      out.maoDeObraPct = Math.round(((alvo - fixos) / n.materialBruto - 1) * 1000) / 10
    } else {
      avisos.push("Material zerado: não é possível calcular o % de lucro")
      out.maoDeObraPct = 0
    }
  }
  out.total = total
  out.maoDeObra = total - fixos - out.material
  out.unitario = Math.round(total / qtd)
  return out
}
