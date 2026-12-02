// @vitest-environment jsdom
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { calcularItem } from '../../src/shared/motor/item'
import type { ItemEntrada } from '../../src/shared/motor/item'
import { seedParaCadastro } from '../../src/shared/seed'
import type { SeedJson } from '../../src/shared/seed'
import { itemDoCalculo, orcamentoVazio, resumir } from '../../src/shared/orcamento'
import type { ItemOrcamento, Orcamento } from '../../src/shared/orcamento'
import PdfCliente from '../../src/renderer/src/pdf/PdfCliente'
import PdfInterno from '../../src/renderer/src/pdf/PdfInterno'

const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(seed)
const base: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
const produto = (nome: string) => [...cad.produtos.values()].find((p) => p.nome === nome)!
function doProduto(nome: string, e: Partial<ItemEntrada>): ItemOrcamento {
  const p = produto(nome)
  const entrada = { ...base, produtoId: p.id, ...e }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), p)
}
const PLACA = 'Placa PVC + adesivo impresso'
const placa = (e: Partial<ItemEntrada> = {}): ItemOrcamento => doProduto(PLACA, { quantidade: 4, larguraCm: 60, alturaCm: 40, ...e })

function pedido(itens: ItemOrcamento[], extra: Partial<Orcamento> = {}): Orcamento {
  return {
    ...orcamentoVazio(seed.configOrcamento, 'Josevaldo', '2026-10-13'), id: 5, os: 958, versao: 1, aprovadoEm: '2026-10-13T15:00:00',
    cliente: { id: 1, nome: 'Erika Vilhalva', documento: '', telefone: '(67) 99812-4410', rua: '', numero: '', bairro: '', cidade: '' },
    itens, aplicarMinimo: false, ...extra,
  }
}

let logoBanco: string | null = null
function instalar(o: Orcamento, valorMinimo = 0): void {
  const ok = (v: unknown) => vi.fn(async () => ({ ok: true, valor: v }))
  ;(window as unknown as { api: unknown }).api = {
    lerOrcamento: ok(o), lerEmpresa: ok(seed.empresa), lerCondicoes: ok(seed.condicoes),
    lerConfig: ok({ ...seed.config, valorMinimo }), lerLogo: vi.fn(async () => ({ ok: true, valor: logoBanco })),
  }
}
async function montar(o: Orcamento, valorMinimo = 0, onPronto = vi.fn()) {
  instalar(o, valorMinimo)
  const r = render(<PdfInterno orcamentoId={5} onPronto={onPronto} />)
  await screen.findByText(/Orçamento nº 958/)
  return { ...r, onPronto }
}
const reais = (c: number): string => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100).replace(/ /g, ' ')
const texto = (c: HTMLElement): string => (c.textContent ?? '').replace(/ /g, ' ')

Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true })
afterEach(() => { cleanup(); logoBanco = null })

describe('PdfInterno', () => {
  test('aprovado: título Ordem de Serviço com o mesmo número', async () => {
    instalar(pedido([placa()], { status: 'entregue' }))
    render(<PdfInterno orcamentoId={5} onPronto={vi.fn()} />)
    expect(await screen.findByText('Ordem de Serviço nº 958 · detalhamento')).toBeTruthy()
  })

  test('mostra o selo, o título, a linha de datas e as linhas de custo', async () => {
    const { container } = await montar(pedido([placa()]))
    const t = texto(container)
    expect(t).toContain('USO INTERNO — não enviar ao cliente')
    expect(t).toContain('Orçamento nº 958 · detalhamento')
    expect(t).toContain('13/10/2026 · aprovado 13/10/2026 · Josevaldo')
    expect(t).toContain('Erika Vilhalva · (67) 99812-4410')
    expect(t).toContain('Chapa PVC 2x1 m')
    expect(t).toContain('Material')
    expect(t).toContain('Lucro')
    expect(t).toMatch(/\d+(,\d)?% sobre o material/)
  })

  test('item com encaixe mostra "4 de 6 peças" e o aproveitamento', async () => {
    const i = placa()
    expect(i.calculado.encaixe?.tipo).toBe('chapa')
    const { container } = await montar(pedido([i]))
    expect(texto(container)).toMatch(/4 de 6 peças na chapa · aproveitamento 72%/)
  })

  test('item ajustado à mão mostra o preço digitado e o % resultante', async () => {
    const i = placa({ precoManual: 100000 })
    expect(i.calculado.ajustadoManualmente).toBe(true)
    const pct = Math.round((i.calculado.maoDeObra / i.calculado.material) * 100)
    const { container } = await montar(pedido([i]))
    expect(texto(container)).toContain(`preço digitado · equivale a ${pct}%`)
  })

  test('instalação e arte aparecem como linhas quando > 0 e somadas no resumo', async () => {
    const i = placa({ quantidade: 1, instalacao: 4000, arte: 2500 })
    const { container } = await montar(pedido([i]))
    const t = texto(container)
    expect(t).toContain('Instalação')
    expect(t).toContain('Arte')
    expect(t).toContain(`Instalação e arte${reais(6500)}`)
  })

  test('mão de obra em R$ vira linha própria e entra no lucro, não em instalação e arte', async () => {
    const i = placa({ quantidade: 1, instalacao: 4000, maoDeObraValor: 3000 })
    const o = pedido([i])
    const { container } = await montar(o)
    const t = texto(container)
    expect(t).toContain('Mão de obra30,00')
    expect(t).toContain(`Instalação e arte${reais(4000)}`)
    expect(t).toContain(`Lucro · ${Math.round((resumir(o, { ...seed.config, valorMinimo: 0 }).lucro / i.calculado.total!) * 100)}% da venda${reais(i.calculado.maoDeObra + 3000)}`)
  })

  test('sem mão de obra em R$ a linha não aparece', async () => {
    const { container } = await montar(pedido([placa()]))
    expect(texto(container)).not.toContain('Mão de obra')
  })

  test('resumo com desconto: total = material + instalação e arte + lucro', async () => {
    const i = placa({ quantidade: 1, instalacao: 4000 })
    const o = pedido([i], { desconto: { tipo: 'reais', valor: 1000 } })
    const { container } = await montar(o)
    const r = resumir(o, { ...seed.config, valorMinimo: 0 })
    const t = texto(container)
    expect(t).toContain(`Desconto-${reais(1000)}`)
    expect(r.total).toBe(i.calculado.material + i.calculado.instalacao + r.lucro)
    expect(t).toContain(`Total do pedido${reais(r.total)}`)
    expect(t).toContain(`Material${reais(i.calculado.material)}`)
    expect(t).toContain(`${reais(r.lucro)}`)
  })

  test('resumo com valor mínimo: ajuste vira linha e a identidade se mantém', async () => {
    const barato = pedido([placa({ quantidade: 1, larguraCm: 10, alturaCm: 10 })], { aplicarMinimo: true })
    const { container } = await montar(barato, 500000)
    const rm = resumir(barato, { ...seed.config, valorMinimo: 500000 })
    const c = barato.itens[0].calculado
    expect(rm.ajusteMinimo).toBeGreaterThan(0)
    expect(texto(container)).toContain('Ajuste do valor mínimo do pedido')
    expect(rm.total).toBe(c.material + c.instalacao + c.arte + rm.lucro)
    expect(texto(container)).toContain(`Total do pedido${reais(rm.total)}`)
  })

  test('orçamento antigo sem linhas de custo nem encaixe não quebra e omite o cálculo', async () => {
    const i = placa()
    const antigo = { ...i, calculado: { ...i.calculado, linhas: undefined, encaixe: undefined, maoDeObraPct: undefined } } as unknown as ItemOrcamento
    const { container } = await montar(pedido([antigo]))
    const t = texto(container)
    expect(t).toContain('Lucro')
    expect(t).not.toContain('sobre o material')
    expect(t).not.toContain('peças na chapa')
  })

  test('chama onPronto uma vez, só depois de logo e fontes', async () => {
    let fontes!: () => void
    Object.defineProperty(document, 'fonts', { value: { ready: new Promise<void>((r) => { fontes = r }) }, configurable: true })
    try {
      const { container, onPronto } = await montar(pedido([placa()]))
      await waitFor(() => expect(container.querySelector('img')).toBeTruthy())
      fireEvent.load(container.querySelector('img') as HTMLImageElement)
      await new Promise((r) => setTimeout(r, 30))
      expect(onPronto).not.toHaveBeenCalled() // faltam as fontes
      fontes()
      await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
      fireEvent.load(container.querySelector('img') as HTMLImageElement)
      await new Promise((r) => setTimeout(r, 30))
      expect(onPronto).toHaveBeenCalledTimes(1)
    } finally {
      Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true })
    }
  })

  test('erro ao carregar mostra mensagem e não chama onPronto', async () => {
    const onPronto = vi.fn()
    ;(window as unknown as { api: unknown }).api = {
      lerOrcamento: vi.fn(async () => ({ ok: false, erro: 'x' })), lerConfig: vi.fn(), lerLogo: vi.fn(async () => ({ ok: true, valor: null })),
    }
    render(<PdfInterno orcamentoId={5} onPronto={onPronto} />)
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar o orçamento para o PDF.')
    await new Promise((r) => setTimeout(r, 30))
    expect(onPronto).not.toHaveBeenCalled()
  })
})

describe('PdfInterno: anexo', () => {
  afterEach(() => { delete (window as unknown as { sistema?: unknown }).sistema })
  test('anexo de imagem aparece depois do resumo; pronto só depois da imagem', async () => {
    const lerAnexoImagem = vi.fn(async () => ({ ok: true, valor: 'data:image/jpeg;base64,CCCC' }))
    ;(window as unknown as { sistema: unknown }).sistema = { lerAnexoImagem }
    const { container, onPronto } = await montar(pedido([placa()], { anexo: 'anexos/fachada.jpg' }))
    const img = await waitFor(() => { const i = container.querySelector('.pdf-anexo img'); expect(i).toBeTruthy(); return i as HTMLImageElement })
    expect(img.getAttribute('src')).toBe('data:image/jpeg;base64,CCCC')
    expect(texto(container)).toContain('Arte / referência')
    const ordem = [...container.querySelectorAll('.resumo-int, .pdf-anexo')].map((e) => e.className)
    expect(ordem[ordem.length - 1]).toContain('pdf-anexo')
    fireEvent.load(container.querySelector('.pdf-hd img') as HTMLImageElement)
    await new Promise((r) => setTimeout(r, 30))
    expect(onPronto).not.toHaveBeenCalled()
    fireEvent.load(img)
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
  })
})

describe('logo do banco', () => {
  test('PdfInterno usa o logo de lerLogo quando houver', async () => {
    logoBanco = 'data:image/png;base64,AAAA'
    const a = await montar(pedido([placa()]))
    await waitFor(() => expect((a.container.querySelector('img') as HTMLImageElement).src).toBe(logoBanco))
  })

  test('PdfCliente usa o logo de lerLogo e só avisa pronto depois que ele carrega', async () => {
    logoBanco = 'data:image/png;base64,BBBB'
    instalar(pedido([placa()]))
    const onPronto = vi.fn()
    const { container } = render(<PdfCliente orcamentoId={5} onPronto={onPronto} />)
    await screen.findByText(/Orçamento nº 958/)
    await waitFor(() => expect((container.querySelector('img') as HTMLImageElement).src).toBe(logoBanco))
    fireEvent.load(container.querySelector('img') as HTMLImageElement)
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
  })
})

describe('logo do banco quebrado', () => {
  test.each([['PdfCliente', PdfCliente], ['PdfInterno', PdfInterno]])('%s cai no logo embutido e avisa pronto', async (_n, Tela) => {
    logoBanco = 'data:image/png;base64,QUEBRADO'
    instalar(pedido([placa()]))
    const onPronto = vi.fn()
    const { container } = render(<Tela orcamentoId={5} onPronto={onPronto} />)
    await screen.findByText(/Orçamento nº 958/)
    const img = (): HTMLImageElement => container.querySelector('img') as HTMLImageElement
    await waitFor(() => expect(img().src).toBe(logoBanco))
    fireEvent.error(img())
    await waitFor(() => expect(img().src).not.toBe(logoBanco))
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.load(img())
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
  })
})
