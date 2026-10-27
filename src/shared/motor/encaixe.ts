// Motor de encaixe (aproveitamento de material). Medidas em cm.
export interface Peca { l: number; a: number }
export interface Retangulo { x: number; y: number; l: number; a: number }
export interface EncaixeBobina { porLinha: number; linhas: number; comprimentoCm: number; girada: boolean; faixasPorPeca: number; aviso: string | null; desenho: Retangulo[] }
export interface EncaixeChapa { porChapa: number; chapasFracao: number; chapasInteiras: number; girada: boolean; chapasPorPeca: number; aviso: string | null; desenho: Retangulo[] }
export interface EncaixeFolha { porFolha: number; folhas: number; girada: boolean; aviso: string | null; desenho: Retangulo[] }
export interface OpcoesFolha { margemCm: number; espacoCm: number; sangriaCm: number }

const EPS = 1e-9
const MAX_DESENHO = 200

/** Quantas peças de tamanho `p` (com espaço `e`) cabem em `total`. */
function cabem(total: number, p: number, e: number): number {
  if (!(p > 0) || !(total > 0)) return 0
  return Math.max(0, Math.floor((total + e) / (p + e) + EPS))
}

function ceilSeguro(x: number): number {
  return Math.ceil(x - EPS)
}

function grade(
  colunas: number, fileiras: number, l: number, a: number, e: number,
  x0: number, y0: number, limite: number
): Retangulo[] {
  const out: Retangulo[] = []
  const max = Math.min(limite, MAX_DESENHO)
  for (let j = 0; j < fileiras && out.length < max; j++) {
    for (let i = 0; i < colunas && out.length < max; i++) {
      out.push({ x: x0 + i * (l + e), y: y0 + j * (a + e), l, a })
    }
  }
  return out
}

export function encaixeBobina(peca: Peca, qtd: number, larguraUtilCm: number, espacoCm = 0): EncaixeBobina {
  const vazio: EncaixeBobina = { porLinha: 0, linhas: 0, comprimentoCm: 0, girada: false, faixasPorPeca: 1, aviso: null, desenho: [] }
  if (!(qtd > 0)) return vazio
  const e = espacoCm
  const W = larguraUtilCm
  let melhor: { porLinha: number; linhas: number; comp: number; girada: boolean; l: number; a: number } | null = null
  for (const girada of [false, true]) {
    const l = girada ? peca.a : peca.l
    const a = girada ? peca.l : peca.a
    const porLinha = cabem(W, l, e)
    if (porLinha < 1) continue
    const linhas = ceilSeguro(qtd / porLinha)
    const comp = linhas * a + (linhas - 1) * e
    if (!melhor || comp < melhor.comp - EPS) melhor = { porLinha, linhas, comp, girada, l, a }
  }
  if (melhor) {
    return {
      porLinha: melhor.porLinha, linhas: melhor.linhas, comprimentoCm: melhor.comp, girada: melhor.girada,
      faixasPorPeca: 1, aviso: null,
      desenho: grade(Math.min(melhor.porLinha, qtd), 1, melhor.l, melhor.a, e, 0, 0, Infinity),
    }
  }
  const menor = Math.min(peca.l, peca.a)
  const maior = Math.max(peca.l, peca.a)
  const faixas = W > 0 ? Math.max(1, ceilSeguro(menor / W)) : 1
  return {
    porLinha: 1, linhas: Math.ceil(qtd), comprimentoCm: qtd * faixas * maior, girada: false, faixasPorPeca: faixas,
    aviso: `Peça maior que a bobina: precisa de ${faixas} faixas emendadas`,
    desenho: [],
  }
}

export function encaixeChapa(peca: Peca, qtd: number, chapa: Peca): EncaixeChapa {
  const vazio: EncaixeChapa = { porChapa: 0, chapasFracao: 0, chapasInteiras: 0, girada: false, chapasPorPeca: 0, aviso: null, desenho: [] }
  if (!(qtd > 0)) return vazio
  const cN = cabem(chapa.l, peca.l, 0)
  const fN = cabem(chapa.a, peca.a, 0)
  const cG = cabem(chapa.l, peca.a, 0)
  const fG = cabem(chapa.a, peca.l, 0)
  const nN = cN * fN
  const nG = cG * fG
  if (nN > 0 || nG > 0) {
    const girada = nG > nN
    const porChapa = girada ? nG : nN
    const l = girada ? peca.a : peca.l
    const a = girada ? peca.l : peca.a
    const fracao = qtd / porChapa
    return {
      porChapa, chapasFracao: fracao, chapasInteiras: ceilSeguro(fracao), girada, chapasPorPeca: 1, aviso: null,
      desenho: grade(girada ? cG : cN, girada ? fG : fN, l, a, 0, 0, 0, porChapa),
    }
  }
  const normal = ceilSeguro(peca.l / chapa.l) * ceilSeguro(peca.a / chapa.a)
  const rot = ceilSeguro(peca.a / chapa.l) * ceilSeguro(peca.l / chapa.a)
  const porPeca = Math.max(1, Math.min(normal, rot))
  const total = qtd * porPeca
  return {
    porChapa: 0, chapasFracao: total, chapasInteiras: total, girada: rot < normal, chapasPorPeca: porPeca,
    aviso: `Peça maior que a chapa: precisa de ${porPeca} chapas com emendas`,
    desenho: [],
  }
}

export function encaixeFolha(peca: Peca, qtd: number, folha: Peca, op: OpcoesFolha): EncaixeFolha {
  const vazio: EncaixeFolha = { porFolha: 0, folhas: 0, girada: false, aviso: null, desenho: [] }
  if (!(qtd > 0)) return vazio
  const pl = peca.l + 2 * op.sangriaCm
  const pa = peca.a + 2 * op.sangriaCm
  const ul = folha.l - 2 * op.margemCm
  const ua = folha.a - 2 * op.margemCm
  const e = op.espacoCm
  const cN = cabem(ul, pl, e)
  const fN = cabem(ua, pa, e)
  const cG = cabem(ul, pa, e)
  const fG = cabem(ua, pl, e)
  const nN = cN * fN
  const nG = cG * fG
  if (nN === 0 && nG === 0) {
    return { porFolha: 0, folhas: 0, girada: false, aviso: 'Não cabe na folha', desenho: [] }
  }
  const girada = nG > nN
  const porFolha = girada ? nG : nN
  return {
    porFolha, folhas: ceilSeguro(qtd / porFolha), girada, aviso: null,
    desenho: grade(girada ? cG : cN, girada ? fG : fN, girada ? pa : pl, girada ? pl : pa, e, op.margemCm, op.margemCm, porFolha),
  }
}
