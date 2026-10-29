import { formatarReais } from '@shared/dinheiro'

/** Gráfico de linha simples (SVG à mão). `pontos` já está na unidade de exibição, em centavos. */
export function GraficoHistorico({ pontos, sufixo }: { pontos: number[]; sufixo: string }): React.JSX.Element {
  const L = 600
  const A = 150
  const mx = 74 // margem esquerda p/ rótulos
  const mt = 16
  const mb = 16
  const min = Math.min(...pontos)
  const max = Math.max(...pontos)
  const faixa = max - min || 1
  const x = (i: number): number => mx + (pontos.length === 1 ? (L - mx - 16) / 2 : (i * (L - mx - 16)) / (pontos.length - 1))
  const y = (v: number): number => mt + (A - mt - mb) * (1 - (v - min) / faixa)
  const caminho = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p).toFixed(1)}`).join(' ')

  return (
    <svg className="grafico" viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Gráfico do custo ao longo do tempo" preserveAspectRatio="none">
      <line x1={mx} x2={L - 8} y1={y(max)} y2={y(max)} style={{ stroke: 'var(--borda)' }} strokeWidth="1" />
      <line x1={mx} x2={L - 8} y1={y(min)} y2={y(min)} style={{ stroke: 'var(--borda)' }} strokeWidth="1" />
      <text x={mx - 8} y={y(max) + 4} textAnchor="end" fontSize="11" stroke="none" style={{ fill: 'var(--texto3)' }}>{formatarReais(max)}{sufixo}</text>
      <text x={mx - 8} y={y(min) + 4} textAnchor="end" fontSize="11" stroke="none" style={{ fill: 'var(--texto3)' }}>{formatarReais(min)}{sufixo}</text>
      <path d={caminho} style={{ stroke: 'var(--texto)' }} strokeWidth="2" />
      {pontos.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p)} r={i === pontos.length - 1 ? 4.5 : 3} style={{ fill: i === pontos.length - 1 ? 'var(--c)' : 'var(--bg)', stroke: 'var(--texto)' }} strokeWidth="1.6" />
      ))}
    </svg>
  )
}
