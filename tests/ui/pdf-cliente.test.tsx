// @vitest-environment jsdom
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { calcularItem } from '../../src/shared/motor/item'
import type { ItemEntrada } from '../../src/shared/motor/item'
import { seedParaCadastro } from '../../src/shared/seed'
import type { SeedJson } from '../../src/shared/seed'
import { itemDoCalculo, orcamentoVazio } from '../../src/shared/orcamento'
import type { ItemOrcamento, Orcamento } from '../../src/shared/orcamento'
import PdfCliente from '../../src/renderer/src/pdf/PdfCliente'

const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(seed)
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
function livre(descricao: string, quantidade: number, total: number): ItemOrcamento {
  const entrada = { ...vazio, descricaoLivre: descricao, quantidade, precoManual: total }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), null)
}
function camisetas(extra: Partial<Orcamento> = {}): Orcamento {
  return {
    ...orcamentoVazio(seed.configOrcamento, 'Josevaldo', '2026-10-21'), id: 5, os: 981, versao: 1,
    cliente: { id: 1, nome: 'Grupo É os Guri Pai', documento: '', telefone: '(67) 99999-0000', rua: '', numero: '', bairro: '', cidade: '' },
    itens: [livre('Camiseta 100% poliéster, manga curta', 38, 190000), livre('Camiseta 100% poliéster, manga longa', 9, 58500)],
    entradaPct: 70, aplicarMinimo: false, pagamento: ['PIX', 'Cartão'], prazo: 'Entrega em 7 dias úteis', ...extra,
  }
}

function instalar(o: Orcamento, valorMinimo = 0): void {
  const ok = (v: unknown) => vi.fn(async () => ({ ok: true, valor: v }))
  ;(window as unknown as { api: unknown }).api = {
    lerOrcamento: ok(o), lerEmpresa: ok(seed.empresa), lerCondicoes: ok(seed.condicoes),
    lerConfig: ok({ ...seed.config, valorMinimo }),
  }
}
async function montar(o: Orcamento, valorMinimo = 0, onPronto = vi.fn()) {
  instalar(o, valorMinimo)
  const r = render(<PdfCliente orcamentoId={5} onPronto={onPronto} />)
  await screen.findByText(/Orçamento nº 981/)
  return { ...r, onPronto }
}
Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true })
afterEach(cleanup)

describe('PdfCliente', () => {
  test('aprovado: título Ordem de Serviço com o mesmo número e sem validade', async () => {
    instalar(camisetas({ status: 'producao' }))
    const { container } = render(<PdfCliente orcamentoId={5} onPronto={vi.fn()} />)
    await screen.findByText('Ordem de Serviço nº 981')
    const t = container.textContent ?? ''
    expect(t).toContain('21/10/2026')
    expect(t).not.toContain('válido até')
    expect(t).not.toContain('Orçamento nº')
  })

  test('mostra empresa, cliente, itens, total, entrada 70% e restante das camisetas', async () => {
    const { container } = await montar(camisetas())
    const t = container.textContent ?? ''
    expect(t).toContain(seed.empresa.nome)
    expect(t).toContain(seed.empresa.cnpj)
    expect(t).toContain('Grupo É os Guri Pai')
    expect(t).toContain('(67) 99999-0000')
    expect(t).toContain('21/10/2026')
    expect(t).toContain('válido até 20/11/2026')
    expect(t).toContain('Camiseta 100% poliéster, manga curta')
    expect(t).toContain('1.900,00')
    expect(t).toContain('585,00')
    expect(t).toContain('R$ 2.485,00')
    expect(t).toContain('Entrada 70%')
    expect(t).toContain('R$ 1.739,50')
    expect(t).toContain('R$ 745,50')
    expect(t).toContain('PIX · Cartão')
    expect(t).toContain('Entrega em 7 dias úteis')
  })

  test('unitário oculto aparece como —', async () => {
    const o = camisetas()
    o.itens[0] = { ...o.itens[0], ocultarUnitario: true }
    const { container } = await montar(o)
    const linhas = container.querySelectorAll('tbody tr')
    expect(linhas[0].querySelectorAll('td')[2].textContent).toBe('—')
    expect(linhas[1].querySelectorAll('td')[2].textContent).toBe('65,00')
  })

  test('mostra PIX e titular, e as 7 condições na ordem', async () => {
    const { container } = await montar(camisetas())
    expect(container.textContent).toContain(`PIX: ${seed.empresa.pix} — ${seed.empresa.titularPix}`)
    expect(seed.condicoes).toHaveLength(7)
    const itens = [...container.querySelectorAll('.pdf-cond li')].map((li) => li.textContent)
    expect(itens).toEqual(seed.condicoes)
    expect(itens[3]).toBe('Limite de 4 alterações gratuitas na arte; acima disso, acréscimo de R$ 25,00 por alteração.')
    expect(itens[6]).toBe('As cores podem apresentar pequenas variações entre a tela e o material impresso.')
  })

  test('não contém custo, material, mão de obra nem lucro (o texto das condições do dono é a exceção)', async () => {
    const { container } = await montar(camisetas({ observacoes: 'Entregar na loja' }))
    const semCondicoes = seed.condicoes.reduce((t, c) => t.replace(c, ''), container.textContent ?? '')
    expect(semCondicoes).not.toMatch(/lucro|mão de obra|material|custo/i)
  })

  test('valor mínimo aplicado aparece como linha "Valor mínimo do pedido"', async () => {
    const o = camisetas({ aplicarMinimo: true, itens: [livre('Chaveiro', 1, 1000)] })
    const { container } = await montar(o, 5000)
    expect(container.textContent).toContain('Valor mínimo do pedido')
    expect(container.textContent).toContain('R$ 50,00')
  })

  test('desconto aparece só quando existe; sem desconto nem mínimo não há linhas', async () => {
    const { container, unmount } = await montar(camisetas({ desconto: { tipo: 'reais', valor: 5000 } }))
    expect(container.textContent).toContain('Desconto')
    expect(container.textContent).toContain('-R$ 50,00')
    unmount()
    const r2 = await montar(camisetas())
    expect(r2.container.textContent).not.toContain('Desconto')
    expect(r2.container.textContent).not.toContain('Valor mínimo do pedido')
  })

  test('endereço e CPF/CNPJ só aparecem quando preenchidos', async () => {
    const { container, unmount } = await montar(camisetas())
    expect(container.textContent).not.toContain('CPF/CNPJ')
    unmount()
    const o = camisetas()
    o.cliente = { ...o.cliente, documento: '123.456.789-00', rua: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Campo Grande' }
    const r2 = await montar(o)
    expect(r2.container.textContent).toContain('CPF/CNPJ: 123.456.789-00')
    expect(r2.container.textContent).toContain('Rua A, 10 · Centro · Campo Grande')
  })

  test('chama onPronto uma vez, só depois de o logo carregar', async () => {
    const { container, onPronto } = await montar(camisetas())
    await new Promise((r) => setTimeout(r, 30))
    expect(onPronto).not.toHaveBeenCalled()
    fireEvent.load(container.querySelector('img') as HTMLImageElement)
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
    fireEvent.load(container.querySelector('img') as HTMLImageElement)
    await new Promise((r) => setTimeout(r, 30))
    expect(onPronto).toHaveBeenCalledTimes(1)
  })

  test('erro ao carregar mostra mensagem e não chama onPronto', async () => {
    const onPronto = vi.fn()
    ;(window as unknown as { api: unknown }).api = {
      lerOrcamento: vi.fn(async () => ({ ok: false, erro: 'x' })), lerEmpresa: vi.fn(), lerCondicoes: vi.fn(), lerConfig: vi.fn(),
    }
    render(<PdfCliente orcamentoId={5} onPronto={onPronto} />)
    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível carregar o orçamento para o PDF.')
    expect(onPronto).not.toHaveBeenCalled()
  })

  test('erro ao carregar o logo mostra mensagem e não chama onPronto', async () => {
    const { container, onPronto } = await montar(camisetas())
    fireEvent.error(container.querySelector('img') as HTMLImageElement)
    expect((await screen.findByRole('alert')).textContent).toContain('logo')
    await new Promise((r) => setTimeout(r, 30))
    expect(onPronto).not.toHaveBeenCalled()
  })
})

describe('PdfCliente: anexo', () => {
  const IMG = 'data:image/png;base64,AAAA'
  afterEach(() => { delete (window as unknown as { sistema?: unknown }).sistema })
  function comSistema(valor: string | null) {
    const lerAnexoImagem = vi.fn(async () => ({ ok: true, valor }))
    ;(window as unknown as { sistema: unknown }).sistema = { lerAnexoImagem }
    return lerAnexoImagem
  }

  test('anexo de imagem aparece em "Arte / referência"; pronto só depois do logo e da imagem', async () => {
    const ler = comSistema(IMG)
    const { container, onPronto } = await montar(camisetas({ anexo: 'anexos/20261028-arte.png' }))
    const img = await waitFor(() => { const i = container.querySelector('.pdf-anexo img'); expect(i).toBeTruthy(); return i as HTMLImageElement })
    expect(ler).toHaveBeenCalledWith('anexos/20261028-arte.png')
    expect(img.getAttribute('src')).toBe(IMG)
    expect(container.textContent).toContain('Arte / referência')
    fireEvent.load(container.querySelector('.pdf-hd img') as HTMLImageElement)
    await new Promise((r) => setTimeout(r, 30))
    expect(onPronto).not.toHaveBeenCalled()
    fireEvent.load(img)
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
  })

  test('anexo que não é imagem (Corel, PDF) não aparece nem é lido', async () => {
    const ler = comSistema(IMG)
    const { container, onPronto } = await montar(camisetas({ anexo: 'anexos/20261028-arte.cdr' }))
    fireEvent.load(container.querySelector('.pdf-hd img') as HTMLImageElement)
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
    expect(container.querySelector('.pdf-anexo')).toBeNull()
    expect(ler).not.toHaveBeenCalled()
  })

  test('imagem sumida ou que não carrega: o PDF sai sem ela', async () => {
    comSistema(null)
    const r1 = await montar(camisetas({ anexo: 'anexos/sumiu.png' }))
    fireEvent.load(r1.container.querySelector('.pdf-hd img') as HTMLImageElement)
    await waitFor(() => expect(r1.onPronto).toHaveBeenCalledTimes(1))
    expect(r1.container.querySelector('.pdf-anexo')).toBeNull()
    r1.unmount()

    comSistema(IMG)
    const r2 = await montar(camisetas({ anexo: 'anexos/estragada.png' }))
    const img = await waitFor(() => { const i = r2.container.querySelector('.pdf-anexo img'); expect(i).toBeTruthy(); return i as HTMLImageElement })
    fireEvent.error(img)
    fireEvent.load(r2.container.querySelector('.pdf-hd img') as HTMLImageElement)
    await waitFor(() => expect(r2.onPronto).toHaveBeenCalledTimes(1))
    expect(r2.container.querySelector('.pdf-anexo')).toBeNull()
  })
})

describe('PdfCliente: pagamento', () => {
  test('sem formas de pagamento e sem PIX não mostra o título Pagamento', async () => {
    ;(window as unknown as { api: unknown }).api = {
      lerOrcamento: vi.fn(async () => ({ ok: true, valor: camisetas({ pagamento: [] }) })),
      lerEmpresa: vi.fn(async () => ({ ok: true, valor: { ...seed.empresa, pix: '', titularPix: '' } })),
      lerCondicoes: vi.fn(async () => ({ ok: true, valor: seed.condicoes })),
      lerConfig: vi.fn(async () => ({ ok: true, valor: seed.config })),
    }
    const { container } = render(<PdfCliente orcamentoId={5} onPronto={vi.fn()} />)
    await screen.findByText(/Orçamento nº 981/)
    expect(container.textContent).not.toContain('Pagamento')
  })
  test('com PIX mostra o título Pagamento mesmo sem formas', async () => {
    const { container } = await montar(camisetas({ pagamento: [] }))
    expect(container.textContent).toContain('Pagamento')
  })
})
