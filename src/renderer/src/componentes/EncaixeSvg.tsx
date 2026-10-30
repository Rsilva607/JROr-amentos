import { formatarNumero } from '@shared/dinheiro'
import type { ItemCalculado } from '@shared/motor/item'
import type { EncaixeBobina, EncaixeChapa, EncaixeFolha, Retangulo } from '@shared/motor/encaixe'

const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')
const pct = (n: number): string => `${Math.round(n)}%`

interface Quadro {
  titulo: string
  /** Tamanho do material, em cm (o desenho fica em escala). */
  largura: number; altura: number
  usados: Retangulo[]; livres: Retangulo[]
  esq: string; dir: string | null
  extra: string | null
}

function quadroChapa(r: EncaixeChapa, l: number, a: number): Quadro {
  if (r.porChapa <= 0) {
    return { titulo: `chapa ${num(l / 100)}×${num(a / 100)} m`, largura: l, altura: a, usados: [], livres: [], esq: `${r.chapasInteiras} ${r.chapasInteiras === 1 ? 'chapa' : 'chapas'} no total`, dir: null, extra: null }
  }
  const todos = r.desenho
  const ultima = r.chapasInteiras === 1
  const usadas = ultima ? Math.min(todos.length, Math.round(r.chapasFracao * r.porChapa)) : todos.length
  const resto = r.chapasInteiras > 1 ? Math.round(r.chapasFracao * r.porChapa) - (r.chapasInteiras - 1) * r.porChapa : usadas
  const usoUltima = Math.min(r.porChapa, Math.max(0, resto))
  return {
    titulo: `chapa ${num(l / 100)}×${num(a / 100)} m`, largura: l, altura: a,
    usados: todos.slice(0, usadas), livres: todos.slice(usadas),
    esq: r.chapasInteiras === 1
      ? `${r.porChapa} por chapa · usa ${usadas}/${r.porChapa} da chapa`
      : `${r.porChapa} por chapa · ${r.chapasInteiras} chapas`,
    dir: `sobra ${pct((1 - usoUltima / r.porChapa) * 100)}`,
    extra: r.chapasInteiras > 1 && usoUltima < r.porChapa ? `A última chapa usa ${usoUltima}/${r.porChapa}.` : null,
  }
}

function quadroFolha(r: EncaixeFolha, l: number, a: number, quantidade: number | null): Quadro {
  if (r.porFolha <= 0) return { titulo: `folha ${num(l)}×${num(a)} cm`, largura: l, altura: a, usados: [], livres: [], esq: 'a peça não cabe na folha', dir: null, extra: null }
  const unica = r.folhas === 1 && quantidade !== null && quantidade > 0 && quantidade < r.porFolha
  const usadas = unica ? Math.round(quantidade) : r.desenho.length
  const ultima = quantidade !== null && quantidade > 0 ? quantidade - (r.folhas - 1) * r.porFolha : r.porFolha
  return {
    titulo: `folha ${num(l)}×${num(a)} cm`, largura: l, altura: a,
    usados: r.desenho.slice(0, usadas), livres: r.desenho.slice(usadas),
    esq: `${r.porFolha} por folha · ${r.folhas} ${r.folhas === 1 ? 'folha' : 'folhas'}`,
    dir: null,
    extra: r.folhas > 1 && ultima > 0 && ultima < r.porFolha ? `A última folha usa ${ultima}/${r.porFolha}.` : null,
  }
}

function quadroBobina(r: EncaixeBobina, larg: number): Quadro {
  const linha = r.desenho.reduce((m, p) => Math.max(m, p.a), 0)
  return {
    titulo: `bobina ${num(larg)} cm`, largura: larg, altura: linha,
    usados: r.desenho, livres: [],
    esq: `${r.porLinha} por linha · ${num(r.comprimentoCm / 100)} m`, dir: null, extra: null,
  }
}

/** Desenho do aproveitamento do material, em escala. Peças em ciano claro, sobra em cinza. */
export function EncaixeSvg({ encaixe, quantidade = null, aproveitamento = null }: {
  encaixe: ItemCalculado['encaixe']; quantidade?: number | null
  /** % do material usado (selo "N% usado" no canto); null = sem selo. */
  aproveitamento?: number | null
}): React.JSX.Element | null {
  if (!encaixe) return null
  const { tipo, resultado, material } = encaixe
  const L = material.larguraCm ?? 0
  const A = material.alturaCm ?? 0
  let q: Quadro
  if (tipo === 'chapa') q = quadroChapa(resultado as EncaixeChapa, L, A)
  else if (tipo === 'folha') q = quadroFolha(resultado as EncaixeFolha, L, A, quantidade)
  else q = quadroBobina(resultado as EncaixeBobina, L)

  const desenhar = q.largura > 0 && q.altura > 0 && q.usados.length + q.livres.length > 0
  const fs = q.largura / 25
  const primeira = q.usados[0]
  const px = fs * Math.min(280 / q.largura, 150 / Math.max(q.altura, 1))   // tamanho aproximado do texto na tela
  const rotulo = primeira && px >= 7 && primeira.l >= fs * 3.4 && primeira.a >= fs * 1.5 ? `${num(primeira.l)}×${num(primeira.a)}` : null
  const m = Math.max(q.largura, q.altura) * 0.007

  return (
    <div className="encaixe" role="group" aria-label="Aproveitamento do material">
      <div className="encaixe-topo">
        <span className="lbl">Aproveitamento · {q.titulo}</span>
        {aproveitamento !== null && <span className="encaixe-usado">{aproveitamento}% usado</span>}
      </div>
      {resultado.aviso && <div className="aviso encaixe-aviso" role="alert">{resultado.aviso}</div>}
      {desenhar && (
        <svg viewBox={`${-m} ${-m} ${q.largura + 2 * m} ${q.altura + 2 * m}`} width="100%" style={{ maxHeight: 150 }} role="img" aria-label={`Desenho: ${q.esq}`}>
          <rect x={0} y={0} width={q.largura} height={q.altura} style={{ fill: 'var(--sup)', stroke: 'var(--apagado)' }} vectorEffect="non-scaling-stroke" />
          <g style={{ stroke: 'var(--peca-borda)' }} strokeWidth={1}>
            {q.usados.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.l} height={p.a} style={{ fill: 'var(--peca)' }} vectorEffect="non-scaling-stroke" />)}
          </g>
          <g style={{ stroke: 'var(--texto3)' }} strokeWidth={1} strokeDasharray="3 3" fill="none">
            {q.livres.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.l} height={p.a} vectorEffect="non-scaling-stroke" />)}
          </g>
          {rotulo && primeira && (
            <text x={primeira.x + primeira.l / 2} y={primeira.y + primeira.a / 2 + fs * 0.35} fontSize={fs} textAnchor="middle" style={{ fill: 'var(--texto)' }}>{rotulo}</text>
          )}
        </svg>
      )}
      {tipo === 'bobina' && desenhar && <div className="encaixe-metros">{num((resultado as EncaixeBobina).comprimentoCm / 100)} m de bobina</div>}
      <div className="mini"><span>{q.esq}</span>{q.dir && <span>{q.dir}</span>}</div>
      {q.extra && <div className="mini"><span>{q.extra}</span></div>}
    </div>
  )
}
