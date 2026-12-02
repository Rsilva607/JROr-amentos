import { encaixeBobina, encaixeChapa, encaixeFolha } from './encaixe'
import type { EncaixeBobina, EncaixeChapa, EncaixeFolha, Peca } from './encaixe'
import type { Cadastro, Componente, Material, Produto } from './tipos'

export interface LinhaCusto {
  rotulo: string; materialId: number | null; quantidade: number; unidade: string; custo: number /* centavos, fracionário */
  /** Linha do material terceirizado do item (o relatório soma no fornecedor dele, não em Acabamentos). */
  terceirizado?: true
}
export interface ResultadoComponentes {
  linhas: LinhaCusto[]
  material: number
  encaixe: { tipo: 'bobina' | 'chapa' | 'folha'; resultado: EncaixeBobina | EncaixeChapa | EncaixeFolha; material: Material } | null
  avisos: string[]
  /** Algum componente precisou de largura e altura e a medida não foi informada. */
  faltouMedida: boolean
}

type Encaixe = NonNullable<ResultadoComponentes['encaixe']>

function medidaValida(m: Peca | null): m is Peca {
  return m !== null && m.l > 0 && m.a > 0 && Number.isFinite(m.l) && Number.isFinite(m.a)
}

function unitario(m: Material): number {
  return m.qtdCompra > 0 ? m.custoCompra / m.qtdCompra : 0
}

function arredondarCima(cm: number, passo: number | null): number {
  if (passo === null || !(passo > 0)) return cm
  return Math.ceil(cm / passo - 1e-9) * passo
}

/** Calcula o encaixe de um componente 'encaixe'; devolve null (com aviso) se não for possível. */
function calcularEncaixe(
  mat: Material, regra: Extract<Componente['regra'], { tipo: 'encaixe' }>, medida: Peca, qtd: number, avisos: string[],
): Encaixe | null {
  if (mat.tipo === 'bobina') {
    if (!(mat.larguraCm && mat.larguraCm > 0)) { avisos.push(`Largura da bobina não informada em ${mat.nome}`); return null }
    return { tipo: 'bobina', material: mat, resultado: encaixeBobina(medida, qtd, mat.larguraCm, regra.espacoCm) }
  }
  if (mat.tipo === 'chapa' || mat.tipo === 'folha') {
    if (!(mat.larguraCm && mat.larguraCm > 0 && mat.alturaCm && mat.alturaCm > 0)) {
      avisos.push(`Tamanho da ${mat.tipo} não informado em ${mat.nome}`); return null
    }
    const dim = { l: mat.larguraCm, a: mat.alturaCm }
    if (mat.tipo === 'chapa') return { tipo: 'chapa', material: mat, resultado: encaixeChapa(medida, qtd, dim) }
    return {
      tipo: 'folha', material: mat,
      resultado: encaixeFolha(medida, qtd, dim, { margemCm: regra.margemCm, espacoCm: regra.espacoCm, sangriaCm: regra.sangriaCm }),
    }
  }
  avisos.push(`Regra 'encaixe' não se aplica a ${mat.nome}`)
  return null
}

export function custoComponentes(
  p: Produto, medida: Peca | null, qtd: number, loteQtd: number | null, cad: Cadastro, cobrarChapaInteira: boolean,
  cobrarBarraInteira = false,
): ResultadoComponentes {
  const linhas: LinhaCusto[] = []
  const avisos: string[] = []
  const avisar = (a: string) => { if (!avisos.includes(a)) avisos.push(a) }
  let faltouMedida = false
  const pedirMedida = (): void => { faltouMedida = true; avisar('Informe largura e altura') }
  const ok = medidaValida(medida)

  // Passo 1: encaixes (independe da ordem dos componentes).
  const encaixes = new Map<number, Encaixe>()
  let encaixePrincipal: Encaixe | null = null
  const inativosAvisados = new Set<number>()
  p.componentes.forEach((c, i) => {
    if (c.regra.tipo !== 'encaixe' || !ok) return
    const mat = cad.materiais.get(c.materialId)
    if (!mat) return
    const e = calcularEncaixe(mat, c.regra, medida, qtd, avisos)
    if (!e) return
    encaixes.set(i, e)
    if (e.resultado.aviso) avisar(e.resultado.aviso)
    if (!encaixePrincipal) encaixePrincipal = e
  })
  const encaixeFolhaProduto = [...encaixes.values()].find((e) => e.tipo === 'folha') as
    (Encaixe & { resultado: EncaixeFolha }) | undefined

  // Passo 2: linhas, na ordem da receita.
  p.componentes.forEach((c, i) => {
    const mat = cad.materiais.get(c.materialId)
    if (!mat) { avisar(`Material ${c.materialId} não encontrado`); return }
    if (!mat.ativo && !inativosAvisados.has(mat.id)) { inativosAvisados.add(mat.id); avisar(`Material inativo: ${mat.nome}`) }
    const u = unitario(mat)
    const add = (quantidade: number, unidade: string, custo: number) => {
      linhas.push({ rotulo: mat.nome, materialId: mat.id, quantidade, unidade, custo })
    }
    const r = c.regra

    if (r.tipo === 'fixa') {
      const q = qtd * r.qtd
      add(q, 'un', q * u)
      return
    }
    if (r.tipo === 'lote') {
      const lote = mat.tipo === 'lote' && loteQtd !== null ? mat.lotes.find((l) => l.quantidade === loteQtd) : undefined
      if (!lote) { avisar(`Lote de ${loteQtd} não cadastrado em ${mat.nome}`); return }
      add(lote.quantidade, 'lote', lote.custo)
      return
    }
    if (r.tipo === 'folhas') {
      if (encaixeFolhaProduto) {
        const f = encaixeFolhaProduto.resultado.folhas
        add(f, 'folha', f * u)
      } else if (ok || !p.componentes.some((x) => x.regra.tipo === 'encaixe')) {
        avisar("Regra 'folhas' sem encaixe em folha")
      } else {
        pedirMedida()
      }
      return
    }
    if (!ok) { pedirMedida(); return }

    if (r.tipo === 'area') {
      const m2 = ((medida.l + 2 * r.sobraCm) * (medida.a + 2 * r.sobraCm) / 10000) * r.faces * qtd
      add(m2, 'm²', m2 * u)
      return
    }
    if (r.tipo === 'perimetro' || r.tipo === 'estrutura') {
      const porPeca = r.tipo === 'perimetro'
        ? 2 * (medida.l + medida.a) * r.faces
        : 2 * (medida.l + medida.a) + (r.travessaCadaCm > 0 ? Math.max(0, Math.ceil(medida.l / r.travessaCadaCm - 1e-9) - 1) * medida.a : 0)
      const cm = arredondarCima(porPeca, c.arredondarCm) * qtd
      if (mat.tipo === 'barra') {
        if (!(mat.larguraCm && mat.larguraCm > 0)) { avisar(`Comprimento da barra não informado em ${mat.nome}`); return }
        if (cobrarBarraInteira) {
          const barras = Math.ceil(cm / mat.larguraCm - 1e-9)
          add(barras, 'barra', barras * u)
        } else {
          add(cm / 100, 'm', (cm / mat.larguraCm) * u)
        }
      } else if (mat.tipo === 'unidade') {
        add(cm / 100, 'm', (cm / 100) * u)
      } else if (mat.tipo === 'bobina') {
        const comprado = arredondarCima(cm, mat.compraCadaCm ?? null)
        add(comprado, 'cm', comprado * u)
      } else {
        avisar(`Regra '${r.tipo}' não se aplica a ${mat.nome}`)
      }
      return
    }
    // encaixe
    const e = encaixes.get(i)
    if (!e) return
    if (e.tipo === 'bobina') {
      const res = e.resultado as EncaixeBobina
      // comprado de X em X cm: arredonda para cima e a sobra já cobre a perda
      if (mat.compraCadaCm && mat.compraCadaCm > 0) {
        const comprado = arredondarCima(res.comprimentoCm, mat.compraCadaCm)
        add(comprado, 'cm', comprado * u)
      } else {
        add(res.comprimentoCm, 'cm', res.comprimentoCm * u * (1 + mat.perdaPct / 100))
      }
    } else if (e.tipo === 'chapa') {
      const res = e.resultado as EncaixeChapa
      const n = cobrarChapaInteira || res.aviso ? res.chapasInteiras : res.chapasFracao
      add(n, 'chapa', n * u)
    } else {
      const res = e.resultado as EncaixeFolha
      add(res.folhas, 'folha', res.folhas * u)
    }
  })

  const material = linhas.reduce((s, l) => s + l.custo, 0)
  return { linhas, material, encaixe: encaixePrincipal, avisos, faltouMedida }
}
