import { useEffect, useState } from 'react'
import type { Resposta } from '@shared/api'
import { montarRelatorio } from '@shared/relatorios'
import type { DadosRelatorio, Periodo, Relatorio } from '@shared/relatorios'
import type { SeedEmpresa } from '@shared/seed'
import { atendenteLembrado } from '../atendente'

export interface DadosPdfRelatorio { dados: DadosRelatorio; rel: Relatorio; empresa: SeedEmpresa }

async function ler<T>(p: Promise<Resposta<T>>): Promise<T> {
  const r = await p
  if (!r.ok) throw new Error(r.erro)
  return r.valor
}

/** Carrega e monta o relatório do período (os números vêm só do `montarRelatorio`). */
export function useRelatorioPdf(periodo: Periodo): { dados: DadosPdfRelatorio | null; erro: string | null; setErro: (e: string) => void } {
  const [dados, setDados] = useState<DadosPdfRelatorio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const { de, ate } = periodo
  useEffect(() => {
    let vivo = true
    void (async () => {
      try {
        const d = await ler(window.api.dadosRelatorio({ de, ate }))
        const empresa = await ler(window.api.lerEmpresa())
        if (vivo) setDados({ dados: d, rel: montarRelatorio(d), empresa })
      } catch {
        if (vivo) setErro('Não foi possível carregar o relatório para o PDF.')
      }
    })()
    return () => { vivo = false }
  }, [de, ate])
  return { dados, erro, setErro }
}

/** "Gerado em dd/mm/aaaa HH:mm por <atendente lembrado neste computador>." */
export function textoGerado(agora = new Date()): string {
  const dois = (n: number): string => String(n).padStart(2, '0')
  const quando = `${dois(agora.getDate())}/${dois(agora.getMonth() + 1)}/${agora.getFullYear()} ${dois(agora.getHours())}:${dois(agora.getMinutes())}`
  const quem = atendenteLembrado()?.trim()
  return `Gerado em ${quando}${quem ? ` por ${quem}` : ''}.`
}
