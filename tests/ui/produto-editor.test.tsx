// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Produtos from '../../src/renderer/src/telas/Produtos'
import { montarProduto, doProduto } from '../../src/renderer/src/telas/ProdutoEditor'

const mat = (id: number, nome: string, tipo: string, custoCompra: number, extra: Record<string, unknown> = {}) => ({
  id, nome, categoria: 'Geral', tipo, custoCompra, qtdCompra: 1, larguraCm: null, alturaCm: null,
  perdaPct: 0, lotes: [], ativo: true, estimado: false, ...extra,
})
const MATERIAIS = [
  mat(4, 'Adesivo brilho', 'area', 2600),
  mat(16, 'Chapa PVC 2x1 m', 'chapa', 6990, { larguraCm: 200, alturaCm: 100 }),
  mat(20, 'Barra de ferro 6 m', 'barra', 9000, { larguraCm: 600 }),
  mat(22, 'Parafusos cavalete', 'unidade', 50),
]
const prod = (id: number, nome: string, extra: Record<string, unknown> = {}) => ({
  id, nome, categoria: 'Placas/Chapas', origem: 'propria', pedeMedida: true, larguraPadraoCm: 60, alturaPadraoCm: 40,
  componentes: [], acabamentos: [], maoDeObraPct: 235, faixas: [], entradaPct: 50, prazoDias: 3, temInstalacao: false,
  descricaoModelo: '{produto} {medida}', ativo: true, favorito: false, estimado: false, ...extra,
})
const PLACA = prod(12, 'Placa PVC + adesivo impresso', {
  componentes: [
    { materialId: 16, regra: { tipo: 'encaixe', margemCm: 0, espacoCm: 0, sangriaCm: 0 }, arredondarCm: null },
    { materialId: 4, regra: { tipo: 'area', faces: 1, sobraCm: 0 }, arredondarCm: null },
  ],
})
const CAVALETE = prod(13, 'Cavalete', {
  componentes: [
    { materialId: 20, regra: { tipo: 'estrutura', travessaCadaCm: 100 }, arredondarCm: 100 },
    { materialId: 22, regra: { tipo: 'fixa', qtd: 1 }, arredondarCm: null },
  ],
})

function instalarApi(extra: Record<string, unknown> = {}): Record<string, ReturnType<typeof vi.fn>> {
  const ok = (valor: unknown) => vi.fn(async () => ({ ok: true, valor }))
  const api = {
    listarProdutos: ok([PLACA, CAVALETE]), listarMateriais: ok(MATERIAIS), listarAcabamentos: ok([]),
    listarCategorias: ok([{ id: 1, nome: 'Placas/Chapas', icone: 'square', ordem: 1, ativo: true }]),
    lerConfig: ok({ valorMinimo: 5000, passoArredondamento: 100 }),
    salvarProduto: ok(12), alternarFavorito: ok(undefined), desativarProduto: ok(undefined), duplicarProduto: ok(99),
    ...extra,
  }
  ;(window as unknown as { api: unknown }).api = api
  return api as never
}
const montar = () => render(<AvisoProvider><Produtos /></AvisoProvider>)
afterEach(() => { delete (window as unknown as { api?: unknown }).api })

describe('editor de produto', () => {
  test('prévia da Placa: R$ 60,00 e, com 300% de mão de obra, R$ 72,00', async () => {
    instalarApi()
    montar()
    fireEvent.click(await screen.findByText('Placa PVC + adesivo impresso'))
    await waitFor(() => expect(screen.getByTestId('previa-total').textContent).toMatch(/R\$\s60,00/))
    fireEvent.change(screen.getByLabelText('Mão de obra (%)'), { target: { value: '300' } })
    await waitFor(() => expect(screen.getByTestId('previa-total').textContent).toMatch(/R\$\s72,00/))
  })

  test('Origem terceirizado esconde a lista de componentes', async () => {
    instalarApi()
    montar()
    fireEvent.click(await screen.findByText('Placa PVC + adesivo impresso'))
    expect(await screen.findByRole('list', { name: 'Componentes' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Terceirizado' }))
    expect(screen.queryByRole('list', { name: 'Componentes' })).toBeNull()
    expect(screen.getByLabelText('Material do fornecedor')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Própria' }))
    expect(screen.getByRole('list', { name: 'Componentes' })).toBeTruthy()
  })

  test('mostra a regra em português', async () => {
    instalarApi()
    montar()
    fireEvent.click(await screen.findByText('Cavalete'))
    const lista = await screen.findByRole('list', { name: 'Componentes' })
    expect(within(lista).getByText('Barra de ferro 6 m: contorno + travessas a cada 100 cm, arredondado para cima a cada 100 cm')).toBeTruthy()
    expect(within(lista).getByText('Parafusos cavalete: 1 por peça')).toBeTruthy()
  })

  test('Duplicar chama duplicarProduto e abre a cópia', async () => {
    const copia = prod(99, 'Placa PVC + adesivo impresso (cópia)')
    let chamadas = 0
    const api = instalarApi({
      listarProdutos: vi.fn(async () => ({ ok: true, valor: ++chamadas === 1 ? [PLACA, CAVALETE] : [PLACA, CAVALETE, copia] })),
    })
    montar()
    await screen.findByText('Cavalete')
    fireEvent.click(screen.getAllByRole('button', { name: 'Duplicar' })[0])
    await waitFor(() => expect(api.duplicarProduto).toHaveBeenCalledWith(12))
    expect(await screen.findByDisplayValue('Placa PVC + adesivo impresso (cópia)')).toBeTruthy()
  })

  test('lista: chip de categoria e chip de estimados filtram', async () => {
    instalarApi({
      listarProdutos: vi.fn(async () => ({ ok: true, valor: [PLACA, { ...CAVALETE, categoria: 'Estruturas', estimado: true }] })),
      listarCategorias: vi.fn(async () => ({ ok: true, valor: [
        { id: 1, nome: 'Placas/Chapas', icone: 'square', ordem: 1, ativo: true },
        { id: 2, nome: 'Estruturas', icone: 'square', ordem: 2, ativo: true },
      ] })),
    })
    montar()
    await screen.findByText('Cavalete')
    fireEvent.click(screen.getByRole('button', { name: 'Placas/Chapas' }))
    expect(screen.queryByText('Cavalete')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    fireEvent.click(screen.getByRole('button', { name: /1 estimado/ }))
    expect(screen.queryByText('Placa PVC + adesivo impresso')).toBeNull()
    expect(screen.getByText('Cavalete')).toBeTruthy()
  })
})

describe('montarProduto', () => {
  test('com pedeMedida desligado grava medida padrão nula', () => {
    const r = { ...doProduto(PLACA as never), pedeMedida: false }
    const m = montarProduto(r, false)
    expect('produto' in m && m.produto.larguraPadraoCm).toBeNull()
    expect('produto' in m && m.produto.alturaPadraoCm).toBeNull()
  })
  test('com pedeMedida ligado mantém a medida padrão', () => {
    const m = montarProduto(doProduto(PLACA as never), false)
    expect('produto' in m && m.produto.larguraPadraoCm).toBe(60)
  })
})
