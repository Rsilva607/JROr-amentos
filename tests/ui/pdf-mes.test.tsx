// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { montarRelatorio, periodoDoMes } from '../../src/shared/relatorios'
import type { DadosRelatorio } from '../../src/shared/relatorios'
import { resumir } from '../../src/shared/orcamento'
import PdfMes from '../../src/renderer/src/pdf/PdfMes'
import { dadosOutubro, seed } from './dados-relatorio'

const reais = (c: number): string => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100).replace(/ /g, ' ')
const texto = (c: HTMLElement): string => (c.textContent ?? '').replace(/ /g, ' ')

let logoBanco: string | null = null
function instalar(d: DadosRelatorio): void {
  const ok = (v: unknown) => vi.fn(async () => ({ ok: true, valor: v }))
  ;(window as unknown as { api: unknown }).api = {
    dadosRelatorio: ok(d), dadosCaixa: ok({ periodo: d.periodo, pedidos: d.aprovados, config: d.config }), lerEmpresa: ok(seed.empresa), lerLogo: vi.fn(async () => ({ ok: true, valor: logoBanco })),
  }
}
Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true })
afterEach(() => { cleanup(); logoBanco = null })

describe('PdfMes', () => {
  test('página do pedido mostra desconto e ajuste do mínimo, e os totais batem com resumir', async () => {
    const d = dadosOutubro()
    const o = d.aprovados[1].orcamento
    o.desconto = { tipo: 'reais', valor: 500 }
    o.aplicarMinimo = true
    o.valorMinimo = 500000
    const r = resumir(o, d.config)
    expect(r.desconto).toBeGreaterThan(0)
    expect(r.ajusteMinimo).toBeGreaterThan(0)
    instalar(d)
    const { container } = render(<PdfMes periodo={periodoDoMes(2026, 10)} onPronto={vi.fn()} />)
    await screen.findByText(/Controle do mês/)
    const pagina = [...container.querySelectorAll('section.mes-pedido')].find((s) => (s.textContent ?? '').includes('OS 902')) as HTMLElement
    const t = texto(pagina)
    expect(t).toContain(`Desconto-${reais(r.desconto)}`)
    expect(t).toContain(`Ajuste do valor mínimo do pedido${reais(r.ajusteMinimo)}`)
    const linha = montarRelatorio(d).pedidos.find((p) => p.id === 2)!
    expect(linha.total).toBe(r.total)
    expect(t).toContain(`Total do pedido${reais(r.total)}`)
    expect(t).toContain(`Material${reais(linha.material)}`)
    expect(t).toContain(reais(r.lucro))
  })

  test('pedido sem desconto nem ajuste não mostra essas linhas', async () => {
    instalar(dadosOutubro())
    const { container } = render(<PdfMes periodo={periodoDoMes(2026, 10)} onPronto={vi.fn()} />)
    await screen.findByText(/Controle do mês/)
    const t = texto(container.querySelector('section.mes-pedido') as HTMLElement)
    expect(t).not.toContain('Desconto')
    expect(t).not.toContain('Ajuste do valor mínimo')
  })

  test('logo do banco que não carrega cai no logo embutido e o PDF avisa pronto', async () => {
    logoBanco = 'data:image/png;base64,QUEBRADO'
    instalar(dadosOutubro())
    const onPronto = vi.fn()
    const { container } = render(<PdfMes periodo={periodoDoMes(2026, 10)} onPronto={onPronto} />)
    await screen.findByText(/Controle do mês/)
    const img = (): HTMLImageElement => container.querySelector('img') as HTMLImageElement
    await waitFor(() => expect(img().src).toBe(logoBanco))
    fireEvent.error(img())
    await waitFor(() => expect(img().src).not.toBe(logoBanco))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.load(img())
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
  })
})
