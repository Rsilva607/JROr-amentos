// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Materiais from '../../src/renderer/src/telas/Materiais'

const mat = (id: number, nome: string, categoria: string) => ({
  id, nome, categoria, tipo: 'area', custoCompra: 3100, qtdCompra: 1, larguraCm: null, alturaCm: null,
  perdaPct: 0, lotes: [], ativo: true, estimado: false,
})

function instalarApi(extra: Record<string, unknown> = {}): void {
  const ok = (valor: unknown) => vi.fn(async () => ({ ok: true, valor }))
  ;(window as unknown as { api: unknown }).api = {
    listarMateriais: ok([mat(1, 'Lona brilho', 'Lonas'), mat(2, 'Cartão 300g', 'Papéis'), mat(3, 'Lona fosca', 'Lonas')]),
    listarFornecedores: ok([]), listarCategorias: ok([]), listarPrecos: ok([]),
    historicoMaterial: ok([]), usadoEm: ok([]),
    ...extra,
  }
}
const montar = () => render(<AvisoProvider><Materiais /></AvisoProvider>)
afterEach(() => { delete (window as unknown as { api?: unknown }).api })

describe('tela Materiais', () => {
  test('lista e filtra sem diferenciar acentos nem maiúsculas', async () => {
    instalarApi()
    montar()
    expect(await screen.findByText('Cartão 300g')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Buscar material…'), { target: { value: 'LONA' } })
    expect(screen.queryByText('Cartão 300g')).toBeNull()
    expect(screen.getByText('Lona brilho')).toBeTruthy()
    expect(screen.getByText('Lona fosca')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText('Buscar material…'), { target: { value: 'cartao' } })
    expect(screen.getByText('Cartão 300g')).toBeTruthy()
  })

  test('chips filtram por categoria e por estimado; chave mostra inativos', async () => {
    instalarApi({
      listarMateriais: vi.fn(async () => ({ ok: true, valor: [
        mat(1, 'Lona brilho', 'Lonas'), { ...mat(2, 'Cartão 300g', 'Papéis'), estimado: true },
        { ...mat(3, 'Lona fosca', 'Lonas'), ativo: false },
      ] })),
    })
    montar()
    expect(await screen.findByText('Lona brilho')).toBeTruthy()
    expect(screen.queryByText('Lona fosca')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Papéis' }))
    expect(screen.queryByText('Lona brilho')).toBeNull()
    expect(screen.getByText('Cartão 300g')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    fireEvent.click(screen.getByRole('button', { name: /1 para conferir/ }))
    expect(screen.queryByText('Lona brilho')).toBeNull()
    expect(screen.getByText('Cartão 300g')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /1 para conferir/ }))
    fireEvent.click(screen.getByRole('switch', { name: 'Mostrar inativos' }))
    expect(screen.getByText('Lona fosca')).toBeTruthy()
  })

  test('coluna Fornecedor mostra o fornecedor do preço padrão, ou —', async () => {
    instalarApi({
      listarMateriais: vi.fn(async () => ({ ok: true, valor: [{ ...mat(1, 'Lona brilho', 'Lonas'), fornecedorId: 5 }, mat(2, 'Cartão 300g', 'Papéis')] })),
      listarFornecedores: vi.fn(async () => ({ ok: true, valor: [{ id: 5, nome: 'Sinal Vinil', ativo: true }] })),
    })
    montar()
    const linha = (nome: string) => screen.getByText(nome).closest('tr') as HTMLElement
    expect(await screen.findByText('Sinal Vinil')).toBeTruthy()
    expect(within(linha('Lona brilho')).getByText('Sinal Vinil')).toBeTruthy()
    expect(within(linha('Cartão 300g')).getByText('—')).toBeTruthy()
  })

  test('erro ao gravar aparece no aviso', async () => {
    instalarApi({ desativarMaterial: vi.fn(async () => ({ ok: false, erro: 'x' })) })
    montar()
    fireEvent.click(await screen.findByText('Lona brilho'))
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Sim, desativar' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('x'))
  })
})

describe('Esc nos diálogos', () => {
  test('com a confirmação aberta sobre o editor, Esc fecha só a confirmação', async () => {
    instalarApi()
    montar()
    fireEvent.click(await screen.findByText('Lona brilho'))
    fireEvent.click(await screen.findByRole('button', { name: 'Desativar' }))
    expect(await screen.findByRole('button', { name: 'Sim, desativar' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('button', { name: 'Sim, desativar' })).toBeNull()
    expect(screen.getByText('Editar material')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByText('Editar material')).toBeNull()
  })
})

describe('fornecedor do lote', () => {
  test('material de lote escolhe o fornecedor no preço padrão', async () => {
    const lote = { ...mat(9, 'Panfleto 10x15', 'Papéis'), tipo: 'lote', custoCompra: 0, lotes: [{ quantidade: 1000, custo: 12000, prazoDias: 4, maoDeObraPct: null }] }
    const salvarPreco = vi.fn(async () => ({ ok: true, valor: 7 }))
    instalarApi({
      listarMateriais: vi.fn(async () => ({ ok: true, valor: [lote] })),
      listarFornecedores: vi.fn(async () => ({ ok: true, valor: [{ id: 1, nome: 'Gráfica X', ativo: true }] })),
      listarPrecos: vi.fn(async () => ({ ok: true, valor: [{ id: 7, materialId: 9, fornecedorId: null, custoCompra: 0, qtdCompra: 1, padrao: true }] })),
      salvarPreco,
    })
    montar()
    fireEvent.click(await screen.findByText('Panfleto 10x15'))
    expect(screen.queryByText('Preços por fornecedor')).toBeNull()
    const sel = await screen.findByLabelText('Fornecedor')
    await waitFor(() => expect(screen.getByRole('option', { name: 'Gráfica X' })).toBeTruthy())
    fireEvent.change(sel, { target: { value: '1' } })
    await waitFor(() => expect(salvarPreco).toHaveBeenCalledWith({ id: 7, materialId: 9, fornecedorId: 1, custoCompra: 0, qtdCompra: 1, padrao: true }))
  })
})

describe('categoria do material', () => {
  test('lista junta as categorias cadastradas e as dos materiais; permite criar outra', async () => {
    const salvarMaterial = vi.fn(async () => ({ ok: true, valor: 1 }))
    instalarApi({
      salvarMaterial,
      listarCategorias: vi.fn(async () => ({ ok: true, valor: [
        { id: 1, nome: 'Banners', icone: 'x', ordem: 1, ativo: true },
        { id: 2, nome: 'Velha', icone: 'x', ordem: 2, ativo: false },
      ] })),
    })
    montar()
    fireEvent.click(await screen.findByText('Lona brilho'))
    const sel = await screen.findByLabelText('Categoria') as HTMLSelectElement
    await waitFor(() => expect([...sel.options].map((o) => o.textContent)).toEqual(['Escolha…', 'Banners', 'Lonas', 'Papéis', 'Nova categoria…']))
    expect(sel.value).toBe('Lonas')
    fireEvent.change(sel, { target: { value: 'Banners' } })
    expect(sel.value).toBe('Banners')
    fireEvent.change(sel, { target: { value: '__nova' } })
    fireEvent.change(screen.getByLabelText('Nome da nova categoria'), { target: { value: 'Máquinas' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(salvarMaterial).toHaveBeenCalledWith(expect.objectContaining({ categoria: 'Máquinas' })))
  })
})

describe('comprado de X em X cm', () => {
  test('só para bobina; preenchido esconde a perda e é gravado', async () => {
    const salvarMaterial = vi.fn(async () => ({ ok: true, valor: 1 }))
    instalarApi({ salvarMaterial })
    montar()
    fireEvent.click(await screen.findByText('Lona brilho'))
    const tipo = await screen.findByLabelText('Como é comprado')
    expect(screen.queryByLabelText('Comprado de quantos em quantos cm')).toBeNull()
    fireEvent.change(tipo, { target: { value: 'bobina' } })
    fireEvent.change(screen.getByLabelText('Largura útil (cm)'), { target: { value: '120' } })
    fireEvent.change(screen.getByLabelText('Comprimento comprado (cm)'), { target: { value: '100' } })
    expect(screen.getByText(/Perda/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Comprado de quantos em quantos cm'), { target: { value: '100' } })
    expect(screen.queryByLabelText('Perda (%)')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(salvarMaterial).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'bobina', compraCadaCm: 100, perdaPct: 0 })))
  })
})

describe('campo Perda (%)', () => {
  test('só aparece para bobina', async () => {
    instalarApi()
    montar()
    fireEvent.click(await screen.findByText('Lona brilho'))
    const tipo = await screen.findByLabelText('Como é comprado')
    fireEvent.change(tipo, { target: { value: 'chapa' } })
    expect(screen.queryByText(/Perda/)).toBeNull()
    fireEvent.change(tipo, { target: { value: 'bobina' } })
    expect(screen.getByText(/Perda/)).toBeTruthy()
    fireEvent.change(tipo, { target: { value: 'area' } })
    expect(screen.queryByText(/Perda/)).toBeNull()
  })
})
