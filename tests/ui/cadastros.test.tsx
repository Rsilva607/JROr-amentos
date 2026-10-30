// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Acabamentos from '../../src/renderer/src/telas/Acabamentos'
import Categorias from '../../src/renderer/src/telas/Categorias'
import Fornecedores from '../../src/renderer/src/telas/Fornecedores'

const ok = (valor: unknown) => vi.fn(async () => ({ ok: true, valor }))
const mat = (id: number, fornecedorId: number | null, ativo = true) => ({
  id, nome: `Material ${id}`, categoria: 'Geral', tipo: 'area', custoCompra: 100, qtdCompra: 1, larguraCm: null, alturaCm: null,
  perdaPct: 0, lotes: [], ativo, estimado: false, fornecedorId,
})
const prod = (id: number, categoria: string, ativo = true) => ({ id, nome: `Produto ${id}`, categoria, ativo })

function instalarApi(api: Record<string, unknown>): void {
  ;(window as unknown as { api: unknown }).api = api
}
afterEach(() => { delete (window as unknown as { api?: unknown }).api })

describe('Fornecedores em cartões', () => {
  test('conta os materiais ativos de cada fornecedor e abre o diálogo ao clicar', async () => {
    instalarApi({
      listarFornecedores: ok([{ id: 1, nome: 'Sinal Vinil', ativo: true }, { id: 2, nome: 'Plotag Center', ativo: true }]),
      listarMateriais: ok([mat(1, 1), mat(2, 1), mat(3, 1), mat(4, 1, false), mat(5, 2), mat(6, null)]),
    })
    render(<AvisoProvider><Fornecedores /></AvisoProvider>)
    const sinal = await screen.findByRole('button', { name: /Sinal Vinil/ })
    expect(sinal.textContent).toContain('3 materiais')
    expect(screen.getByRole('button', { name: /Plotag Center/ }).textContent).toContain('1 material')
    fireEvent.click(sinal)
    expect(await screen.findByText('Editar fornecedor')).toBeTruthy()
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Sinal Vinil')
  })
})

describe('Categorias em cartões', () => {
  test('conta os produtos ativos da categoria e abre o diálogo ao clicar', async () => {
    instalarApi({
      listarCategorias: ok([
        { id: 1, nome: 'Adesivos', icone: 'tag', ordem: 1, ativo: true },
        { id: 2, nome: 'Brindes', icone: 'tag', ordem: 2, ativo: true },
      ]),
      listarProdutos: ok([prod(1, 'Adesivos'), prod(2, 'Adesivos'), prod(3, 'Adesivos', false)]),
    })
    render(<AvisoProvider><Categorias /></AvisoProvider>)
    const adesivos = await screen.findByRole('button', { name: /Adesivos/ })
    expect(adesivos.textContent).toContain('2 produtos')
    expect(screen.getByRole('button', { name: /Brindes/ }).textContent).toContain('nenhum produto ainda')
    fireEvent.click(adesivos)
    expect(await screen.findByText('Editar categoria')).toBeTruthy()
  })
})

describe('Acabamentos em cartões', () => {
  test('custo com sufixo, filtro por cobrança e diálogo ao clicar', async () => {
    instalarApi({
      listarAcabamentos: ok([
        { id: 1, nome: 'Ilhós', cobranca: 'unidade', custo: 35, sugestaoCadaCm: null, ativo: true, estimado: false },
        { id: 2, nome: 'Bainha', cobranca: 'metro_contorno', custo: 220, sugestaoCadaCm: null, ativo: true, estimado: false },
        { id: 3, nome: 'Aplicação', cobranca: 'fixo', custo: 4000, sugestaoCadaCm: null, ativo: true, estimado: false },
      ]),
    })
    render(<AvisoProvider><Acabamentos /></AvisoProvider>)
    const ilhos = await screen.findByRole('button', { name: /Ilhós/ })
    expect(ilhos.textContent).toContain('/un')
    expect(screen.getByRole('button', { name: /Bainha/ }).textContent).toContain('/m')
    fireEvent.click(screen.getByRole('button', { name: 'Por metro' }))
    expect(screen.queryByRole('button', { name: /Ilhós/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Bainha/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Bainha/ }))
    expect(await screen.findByText('Editar acabamento')).toBeTruthy()
  })
})
