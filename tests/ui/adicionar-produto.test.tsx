// @vitest-environment jsdom
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { Produto } from '../../src/shared/motor/tipos'
import type { ItemOrcamento } from '../../src/shared/orcamento'
import type { SeedJson } from '../../src/shared/seed'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import { AdicionarProduto } from '../../src/renderer/src/componentes/AdicionarProduto'

const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson

let produtos: Produto[] = []
let alternar = vi.fn()
function instalarApi(favoritos: string[] = []): void {
  produtos = (seed.produtos as unknown as Produto[]).map((p, i) => ({ ...p, id: p.id ?? i + 1, favorito: favoritos.includes(p.nome) }))
  const ok = (valor: () => unknown) => vi.fn(async () => ({ ok: true, valor: valor() }))
  alternar = vi.fn(async (id: number) => {
    produtos = produtos.map((p) => (p.id === id ? { ...p, favorito: !p.favorito } : p))
    return { ok: true, valor: undefined }
  })
  ;(window as unknown as { api: unknown }).api = {
    listarProdutos: ok(() => produtos), listarMateriais: ok(() => seed.materiais), listarAcabamentos: ok(() => seed.acabamentos),
    listarFornecedores: ok(() => []), listarCategorias: ok(() => seed.categorias.map((c, i) => ({ id: i + 1, ativo: true, ...c }))),
    lerConfig: ok(() => seed.config), alternarFavorito: alternar,
  }
}
afterEach(() => { cleanup(); delete (window as unknown as { api?: unknown }).api })

function montar(props: Partial<React.ComponentProps<typeof AdicionarProduto>> = {}) {
  const onAdicionar = vi.fn()
  const onFechar = vi.fn()
  render(<AvisoProvider><AdicionarProduto aberto editar={null} onAdicionar={onAdicionar} onFechar={onFechar} {...props} /></AvisoProvider>)
  return { onAdicionar, onFechar }
}
const busca = async (): Promise<HTMLInputElement> => (await screen.findByLabelText('Buscar produto')) as HTMLInputElement
const preco = (): string => screen.getByTestId('preco-total').textContent ?? ''
const campo = (r: string): HTMLInputElement => screen.getByLabelText(r) as HTMLInputElement
const linhas = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.adc-lista tbody tr'))
const nomesNaLista = (): string[] => linhas().map((tr) => tr.querySelector('td')?.textContent ?? '')
const botaoAdicionar = (): HTMLButtonElement => screen.getByRole('button', { name: /Adicionar ao orçamento/ }) as HTMLButtonElement

describe('janela adicionar produto', () => {
  test('digitar "cavalete" filtra e Enter escolhe; preço R$ 250,00; Adicionar devolve item e volta para a busca', async () => {
    instalarApi()
    const { onAdicionar, onFechar } = montar()
    const b = await busca()
    expect(document.activeElement).toBe(b)
    fireEvent.change(b, { target: { value: 'cavalete' } })
    await waitFor(() => expect(nomesNaLista()).toEqual(['Cavalete']))
    fireEvent.keyDown(b, { key: 'Enter' })
    await waitFor(() => expect(document.activeElement).toBe(campo('Quantidade')))
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    fireEvent.click(botaoAdicionar())
    expect(onAdicionar).toHaveBeenCalledTimes(1)
    const item = onAdicionar.mock.calls[0][0] as ItemOrcamento
    expect(item.calculado.total).toBe(25000)
    expect(item.produtoNome).toBe('Cavalete')
    expect(item.entrada.produtoId).toBe(produtos.find((p) => p.nome === 'Cavalete')?.id)
    expect(typeof item.chave).toBe('string')
    // não fecha; volta para a busca, vazia
    expect(onFechar).not.toHaveBeenCalled()
    await waitFor(() => expect((screen.getByLabelText('Buscar produto') as HTMLInputElement).value).toBe(''))
    expect(document.activeElement).toBe(screen.getByLabelText('Buscar produto'))
  })

  test('produto com medida mostra o preço por m² na caixa de preço; sem medida, não mostra', async () => {
    instalarApi()
    montar()
    fireEvent.change(await busca(), { target: { value: 'cavalete' } })
    await waitFor(() => expect(nomesNaLista()).toEqual(['Cavalete']))
    fireEvent.keyDown(screen.getByLabelText('Buscar produto'), { key: 'Enter' })
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    expect(screen.getByTestId('preco-m2').textContent).toMatch(/R\$\s357,14 \/ m²/)
    fireEvent.change(campo('Largura (cm)'), { target: { value: '' } })
    await waitFor(() => expect(screen.queryByTestId('preco-m2')).toBeNull())
  })

  test('Enter dentro do formulário com preço válido adiciona', async () => {
    instalarApi()
    const { onAdicionar } = montar()
    const b = await busca()
    fireEvent.change(b, { target: { value: 'cavalete' } })
    await waitFor(() => expect(nomesNaLista()).toEqual(['Cavalete']))
    fireEvent.keyDown(b, { key: 'Enter' })
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    fireEvent.keyDown(campo('Quantidade'), { key: 'Enter' })
    expect(onAdicionar).toHaveBeenCalledTimes(1)
  })

  test('clicar na categoria Cartões mostra só cartões; clicar de novo limpa o filtro', async () => {
    instalarApi()
    montar()
    await waitFor(() => expect(nomesNaLista().length).toBeGreaterThan(10))
    const todos = nomesNaLista().length
    fireEvent.click(await screen.findByRole('button', { name: 'Cartões' }))
    await waitFor(() => expect(nomesNaLista().length).toBeLessThan(todos))
    const cats = linhas().map((tr) => tr.querySelectorAll('td')[1]?.textContent)
    expect(new Set(cats)).toEqual(new Set(['Cartões']))
    fireEvent.click(screen.getByRole('button', { name: 'Cartões' }))
    await waitFor(() => expect(nomesNaLista().length).toBe(todos))
  })

  test('★ chama alternarFavorito e "Ver favoritos" lista só favoritos', async () => {
    instalarApi(['Cavalete'])
    montar()
    await waitFor(() => expect(nomesNaLista().length).toBeGreaterThan(10))
    fireEvent.click(screen.getByRole('button', { name: 'Ver favoritos' }))
    await waitFor(() => expect(nomesNaLista()).toEqual(['Cavalete']))
    fireEvent.click(screen.getByRole('button', { name: 'Desfavoritar Cavalete' }))
    await waitFor(() => expect(alternar).toHaveBeenCalledWith(produtos.find((p) => p.nome === 'Cavalete')?.id))
    await waitFor(() => expect(nomesNaLista()).toEqual([]))
  })

  test('busca sem acento: "cartao" acha "Cartão 4x0"', async () => {
    instalarApi()
    montar()
    fireEvent.change(await busca(), { target: { value: 'cartao 4x0' } })
    await waitFor(() => expect(nomesNaLista()).toContain('Cartão 4x0'))
  })

  test('coluna $ mostra o custo base do material', async () => {
    instalarApi()
    montar()
    fireEvent.change(await busca(), { target: { value: 'placa pvc + adesivo' } })
    await waitFor(() => expect(nomesNaLista()).toEqual(['Placa PVC + adesivo impresso']))
    await waitFor(() => expect(within(linhas()[0]).getByText(/R\$\s\d+,\d\d\/m²/)).toBeTruthy())
  })

  test('item inválido: apagar a largura desabilita Adicionar e mostra o motivo', async () => {
    instalarApi()
    const { onAdicionar } = montar()
    const b = await busca()
    fireEvent.change(b, { target: { value: 'cavalete' } })
    await waitFor(() => expect(nomesNaLista()).toEqual(['Cavalete']))
    fireEvent.keyDown(b, { key: 'Enter' })
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    fireEvent.change(campo('Largura (cm)'), { target: { value: '' } })
    await waitFor(() => expect(preco()).toBe('—'))
    expect(botaoAdicionar().disabled).toBe(true)
    expect(screen.getAllByText('Informe largura e altura').length).toBeGreaterThan(0)
    fireEvent.keyDown(campo('Quantidade'), { key: 'Enter' })
    expect(onAdicionar).not.toHaveBeenCalled()
  })

  test('item avulso: "Arte do logotipo", 1, R$ 80,00 → item livre de 8000', async () => {
    instalarApi()
    const { onAdicionar } = montar()
    fireEvent.click(await screen.findByRole('button', { name: 'Item avulso (preço livre)' }))
    expect(botaoAdicionar().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Descrição'), { target: { value: 'Arte do logotipo' } })
    fireEvent.change(campo('Valor total'), { target: { value: '80,00' } })
    expect(campo('Quantidade').value).toBe('1')
    await waitFor(() => expect(botaoAdicionar().disabled).toBe(false))
    fireEvent.click(botaoAdicionar())
    const item = onAdicionar.mock.calls[0][0] as ItemOrcamento
    expect(item.origem).toBe('livre')
    expect(item.produtoNome).toBeNull()
    expect(item.calculado.total).toBe(8000)
    expect(item.descricao).toBe('Arte do logotipo')
    expect(item.entrada).toMatchObject({ produtoId: null, quantidade: 1, precoManual: 8000, descricaoLivre: 'Arte do logotipo' })
  })

  test('editar: abre com o produto e a quantidade do item e devolve a mesma chave', async () => {
    instalarApi()
    const primeiro = montar()
    const b = await busca()
    fireEvent.change(b, { target: { value: 'placa pvc + adesivo' } })
    await waitFor(() => expect(nomesNaLista()).toEqual(['Placa PVC + adesivo impresso']))
    fireEvent.keyDown(b, { key: 'Enter' })
    await waitFor(() => expect(campo('Quantidade')).toBeTruthy())
    fireEvent.change(campo('Quantidade'), { target: { value: '4' } })
    fireEvent.change(campo('Largura (cm)'), { target: { value: '60' } })
    fireEvent.change(campo('Altura (cm)'), { target: { value: '40' } })
    await waitFor(() => expect(preco()).toMatch(/R\$\s240,00/))
    fireEvent.click(botaoAdicionar())
    const original = primeiro.onAdicionar.mock.calls[0][0] as ItemOrcamento
    cleanup()

    const outro = montar({ editar: { ...original, ocultarUnitario: true } })
    await waitFor(() => expect(campo('Quantidade').value).toBe('4'))
    expect(campo('Largura (cm)').value).toBe('60')
    expect(screen.getAllByText('Placa PVC + adesivo impresso').length).toBeGreaterThan(0)
    fireEvent.change(campo('Quantidade'), { target: { value: '5' } })
    await waitFor(() => expect(preco()).not.toMatch(/R\$\s240,00/))
    expect(screen.queryByRole('button', { name: /Adicionar ao orçamento/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/ }))
    expect(outro.onAdicionar).toHaveBeenCalledTimes(1)
    expect(outro.onFechar).toHaveBeenCalledTimes(1)
    const editado = outro.onAdicionar.mock.calls[0][0] as ItemOrcamento
    expect(editado.chave).toBe(original.chave)
    expect(editado.ocultarUnitario).toBe(true)
    expect(editado.entrada.quantidade).toBe(5)
  })

  test('Esc fecha', async () => {
    instalarApi()
    const { onFechar } = montar()
    await busca()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})
