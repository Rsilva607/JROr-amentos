// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { hojeLocal, orcamentoVazio } from '../../src/shared/orcamento'
import type { ItemListaOrcamento, ItemOrcamento, Orcamento } from '../../src/shared/orcamento'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Orcamentos from '../../src/renderer/src/telas/Orcamentos'

const cfg = { proximaOs: 1, validadeDias: 30, formasPagamento: [], modeloPrazo: '', mensagemWhatsapp: '', diasParado: 3 } as never
function linha(extra: Partial<ItemListaOrcamento>): ItemListaOrcamento {
  return {
    id: 1, os: 981, data: hojeLocal(), clienteId: null, clienteNome: 'Erika Vilhalva', telefone: '(67) 99812-4410', atendente: 'Josevaldo',
    status: 'aguardando', total: 58000, resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30, ...extra,
  }
}
const lista: ItemListaOrcamento[] = [
  linha({ id: 3, os: 983, clienteNome: 'Erika Vilhalva', total: 58000 }),
  linha({ id: 2, os: 982, clienteNome: 'Grupo Gaúcho', status: 'producao', total: 248500, atendente: 'Maria' }),
  linha({ id: 1, os: 981, clienteNome: 'Mercado Sol', status: 'producao', total: 5000 }),
  linha({ id: 4, os: 980, clienteNome: 'Padaria do Zé', status: 'cancelado', total: 9000 }),
]
function itemSo(descricao: string, total: number, ocultarUnitario = false): ItemOrcamento {
  return { chave: descricao, descricao, ocultarUnitario, produtoNome: null, origem: 'livre', entrada: {}, calculado: { total } } as unknown as ItemOrcamento
}
function orc(id: number, itens: ItemOrcamento[]): Orcamento {
  return { ...orcamentoVazio(cfg, 'Josevaldo', hojeLocal()), id, itens }
}
const completos: Record<number, Orcamento> = {
  3: orc(3, [itemSo('Banner 1×2 m', 58000)]),
  2: orc(2, [itemSo('Fachada ACM', 200000, true), itemSo('Letra caixa', 48500)]),
}

let zap = vi.fn()
function instalar(): void {
  zap = vi.fn(async () => ({ ok: true, valor: undefined }))
  ;(window as unknown as { api: unknown }).api = {
    listarOrcamentos: vi.fn(async () => ({ ok: true, valor: lista })),
    lerOrcamento: vi.fn(async (id: number) => (completos[id] ? { ok: true, valor: completos[id] } : { ok: false, erro: 'não achou' })),
    duplicarOrcamento: vi.fn(async () => ({ ok: true, valor: 9 })),
  }
  ;(window as unknown as { sistema: unknown }).sistema = { abrirWhatsapp: zap }
}
afterEach(() => {
  cleanup()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
})

async function montar(onAbrir = vi.fn()): Promise<void> {
  render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={onAbrir} /></AvisoProvider>)
  await within(screen.getByRole('table', { name: 'Orçamentos' })).findByText('Erika Vilhalva')
}
const painel = (): HTMLElement => screen.getByRole('complementary', { name: 'Orçamento selecionado' })

describe('lista de orçamentos com painel', () => {
  test('título e chips mostram contagens da lista inteira', async () => {
    instalar()
    await montar()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('· 4 orçamentos')
    const chip = (n: string): string => screen.getByRole('button', { name: n }).textContent ?? ''
    expect(chip('Todos')).toBe('Todos4')
    expect(chip('Aguardando')).toBe('Aguardando1')
    expect(chip('Em produção')).toBe('Em produção2')
    expect(chip('Entregues')).toBe('Entregues0')
    expect(chip('Cancelados')).toBe('Cancelados1')
    // a contagem não muda ao filtrar
    fireEvent.click(screen.getByRole('button', { name: 'Em produção' }))
    expect(chip('Todos')).toBe('Todos4')
  })

  test('data mostra dd/mm e "hoje"', async () => {
    instalar()
    await montar()
    const tr = document.querySelector('tbody tr') as HTMLElement
    expect(tr.textContent).toContain(`${hojeLocal().slice(8, 10)}/${hojeLocal().slice(5, 7)}hoje`)
  })

  test('painel mostra o selecionado, itens e total; ↓ troca a seleção sem tirar o foco da busca', async () => {
    instalar()
    await montar()
    await within(painel()).findByText('Banner 1×2 m')
    expect(within(painel()).getByRole('heading', { name: 'Erika Vilhalva' })).toBeTruthy()
    expect(within(painel()).getByTestId('painel-total').textContent?.replace(/ /g, ' ')).toBe('R$ 580,00')
    const busca = screen.getByLabelText('Buscar orçamento')
    busca.focus()
    fireEvent.keyDown(busca, { key: 'ArrowDown' })
    expect(within(painel()).getByRole('heading', { name: 'Grupo Gaúcho' })).toBeTruthy()
    await within(painel()).findByText('Fachada ACM')
    // ocultar o unitário não esconde o total do item
    expect(within(painel()).getByText('2.000,00')).toBeTruthy()
    expect(within(painel()).queryByText('Banner 1×2 m')).toBeNull()
    expect(within(painel()).getByTestId('painel-total').textContent?.replace(/ /g, ' ')).toBe('R$ 2.485,00')
    expect(document.activeElement).toBe(busca)
  })

  test('Enter abre o selecionado; botões do painel abrem, duplicam e chamam no WhatsApp', async () => {
    instalar()
    const onAbrir = vi.fn()
    await montar(onAbrir)
    const busca = screen.getByLabelText('Buscar orçamento')
    fireEvent.keyDown(busca, { key: 'ArrowDown' })
    fireEvent.keyDown(busca, { key: 'Enter' })
    expect(onAbrir).toHaveBeenCalledWith(2)
    fireEvent.click(within(painel()).getByRole('button', { name: /Abrir orçamento/ }))
    expect(onAbrir).toHaveBeenLastCalledWith(2)
    fireEvent.click(within(painel()).getByRole('button', { name: /WhatsApp/ }))
    await waitFor(() => expect(zap).toHaveBeenCalledWith(expect.stringContaining('5567998124410')))
    fireEvent.click(within(painel()).getByRole('button', { name: /Duplicar/ }))
    await waitFor(() => expect(onAbrir).toHaveBeenLastCalledWith(9))
  })
})

describe('espiar antes de abrir', () => {
  const linhaDe = (nome: string): HTMLElement => within(screen.getByRole('table', { name: 'Orçamentos' })).getByText(nome).closest('tr') as HTMLElement

  test('parar o mouse numa linha mostra itens e total; Abrir abre; Esc esconde', async () => {
    instalar()
    const onAbrir = vi.fn()
    await montar(onAbrir)
    fireEvent.mouseEnter(linhaDe('Grupo Gaúcho'))
    expect(screen.queryByRole('dialog', { name: /Espiar/ })).toBeNull()
    const cartao = await screen.findByRole('dialog', { name: 'Espiar orçamento nº 982' }, { timeout: 2000 })
    expect(within(cartao).getByText('1 × Fachada ACM')).toBeTruthy()
    expect(within(cartao).getByText('1 × Letra caixa')).toBeTruthy()
    expect(within(cartao).getByTestId('espiar-total').textContent?.replace(/ /g, ' ')).toBe('R$ 2.485,00')
    expect(linhaDe('Grupo Gaúcho').getAttribute('aria-describedby')).toBe('orcs-espiar')
    fireEvent.click(within(cartao).getByRole('button', { name: /Abrir/ }))
    expect(onAbrir).toHaveBeenCalledWith(2)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: /Espiar/ })).toBeNull()
  })

  test('a linha selecionada não espia (o painel já mostra)', async () => {
    instalar()
    await montar()
    fireEvent.mouseEnter(linhaDe('Erika Vilhalva'))
    await new Promise((r) => setTimeout(r, 600))
    expect(screen.queryByRole('dialog', { name: /Espiar/ })).toBeNull()
  })
})
