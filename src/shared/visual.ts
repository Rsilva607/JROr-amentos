import { diasEntre } from './orcamento'

export { diasEntre }

const DIAS_SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** Até 2 letras: as das 2 primeiras palavras com mais de 2 letras; com só uma, completa com a da palavra seguinte. */
export function iniciais(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean)
  if (palavras.length === 0) return ''
  const longas = palavras.filter(p => p.length > 2)
  let escolhidas = longas.slice(0, 2)
  if (escolhidas.length === 0) escolhidas = [palavras[0]]
  else if (escolhidas.length === 1) {
    const i = palavras.indexOf(escolhidas[0])
    if (palavras[i + 1]) escolhidas.push(palavras[i + 1])
  }
  return escolhidas.map(p => p[0].toUpperCase()).join('')
}

export function variacaoPct(atual: number, anterior: number): number | null {
  if (anterior <= 0) return null
  return Math.round(((atual - anterior) / anterior) * 100)
}

function diaDaSemana(dia: string): number {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay()
}

export function rotuloDia(dia: string, hoje: string): string {
  const dias = diasEntre(dia, hoje)
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias >= 2 && dias <= 6) return DIAS_SEMANA[diaDaSemana(dia)]
  return ''
}

export function haQuanto(dias: number): string {
  if (dias <= 0) return 'hoje'
  return dias === 1 ? 'há 1 dia' : `há ${dias} dias`
}
