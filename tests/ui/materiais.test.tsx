// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
