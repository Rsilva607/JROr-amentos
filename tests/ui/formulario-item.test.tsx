// @vitest-environment jsdom
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SeedJson } from '../../src/shared/seed'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Simulador from '../../src/renderer/src/telas/Simulador'

const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson

function instalarApi(): void {
  const ok = (valor: unknown) => vi.fn(async () => ({ ok: true, valor }))
  ;(window as unknown as { api: unknown }).api = {
    listarProdutos: ok(seed.produtos), listarMateriais: ok(seed.materiais), listarAcabamentos: ok(seed.acabamentos),
    lerConfig: ok(seed.config), listarFornecedores: ok([]), listarCategorias: ok(seed.categorias.map((c, i) => ({ id: i + 1, ativo: true, ...c }))),
  }
}
const montar = () => render(<AvisoProvider><Simulador /></AvisoProvider>)
afterEach(() => { cleanup(); delete (window as unknown as { api?: unknown }).api })

async function escolher(nome: string): Promise<void> {
  fireEvent.change(await screen.findByLabelText('Buscar produto'), { target: { value: nome } })
  fireEvent.click(await screen.findByText(nome))
}
const preco = (): string => screen.getByTestId('preco-total').textContent ?? ''
const campo = (rotulo: string): HTMLInputElement => screen.getByLabelText(rotulo) as HTMLInputElement

describe('simulador de preço', () => {
  test('Cavalete: medida padrão 70×100 e R$ 250,00; apagar a largura mostra — e o aviso', async () => {
    instalarApi()
    montar()
    await escolher('Cavalete')
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    expect(campo('Largura (cm)').value).toBe('70')
    expect(campo('Altura (cm)').value).toBe('100')
    fireEvent.change(campo('Largura (cm)'), { target: { value: '' } })
    await waitFor(() => expect(preco()).toBe('—'))
    expect(screen.getAllByText('Informe largura e altura').length).toBeGreaterThan(0)
  })

  test('Placa: "Cobrar chapa inteira" sobe o preço e o desenho mostra 4/6 da chapa', async () => {
    instalarApi()
    montar()
    await escolher('Placa PVC + adesivo impresso')
    fireEvent.change(campo('Quantidade'), { target: { value: '4' } })
    fireEvent.change(campo('Largura (cm)'), { target: { value: '60' } })
    fireEvent.change(campo('Altura (cm)'), { target: { value: '40' } })
    await waitFor(() => expect(preco()).toMatch(/R\$\s240,00/))
    expect(screen.getByText('6 por chapa · usa 4/6 da chapa')).toBeTruthy()
    expect(screen.getByText('sobra 33%')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Cobrar chapa inteira'))
    await waitFor(() => expect(preco()).not.toMatch(/R\$\s240,00/))
    const novo = Number((preco().match(/[\d.]+,\d\d/) ?? ['0'])[0].replace('.', '').replace(',', '.'))
    expect(novo).toBeGreaterThan(240)
  })

  test('Mão de obra (R$) sempre aparece e soma ao preço; aparece no detalhe do custo', async () => {
    instalarApi()
    montar()
    await escolher('Cavalete')
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    expect(screen.queryByText('Mão de obra')).toBeNull()
    fireEvent.change(campo('Mão de obra (R$)'), { target: { value: '30' } })
    await waitFor(() => expect(preco()).toMatch(/R\$\s280,00/))
    const det = screen.getByRole('group', { name: 'Detalhe do custo' })
    expect(det.textContent).toContain('Mão de obra30,00')
    expect(det.textContent).toMatch(/Lucro \(\d+(,\d+)?%\)/)
  })

  test('Cavalete: "Cobrar barra inteira" sobe o preço; placa (sem barra) não mostra a opção', async () => {
    instalarApi()
    montar()
    await escolher('Cavalete')
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    fireEvent.click(await screen.findByLabelText('Cobrar barra inteira'))
    await waitFor(() => expect(preco()).not.toMatch(/R\$\s250,00/))
    const novo = Number((preco().match(/[\d.]+,\d\d/) ?? ['0'])[0].replace('.', '').replace(',', '.'))
    expect(novo).toBeGreaterThan(250)
    cleanup()
    instalarApi()
    montar()
    await escolher('Placa PVC + adesivo impresso')
    fireEvent.change(await screen.findByLabelText('Quantidade'), { target: { value: '4' } })
    fireEvent.change(campo('Largura (cm)'), { target: { value: '60' } })
    fireEvent.change(campo('Altura (cm)'), { target: { value: '40' } })
    await screen.findByLabelText('Cobrar chapa inteira')
    expect(screen.queryByLabelText('Cobrar barra inteira')).toBeNull()
  })

  test('Cartão de visita (Canon) 100: sugestão de 108 e o botão Usar', async () => {
    instalarApi()
    montar()
    await escolher('Cartão de visita (Canon)')
    fireEvent.change(campo('Quantidade'), { target: { value: '100' } })
    expect(await screen.findByText('Com as mesmas 9 folhas saem 108')).toBeTruthy()
    expect(screen.getByText('12 por folha · 9 folhas')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Usar' }))
    expect(campo('Quantidade').value).toBe('108')
    await waitFor(() => expect(screen.queryByText(/Com as mesmas/)).toBeNull())
  })

  test('produto de lote mostra o seletor de lote; Cartão 4x0 com 1.000 = R$ 120,00', async () => {
    instalarApi()
    montar()
    await escolher('Cartão 4x0')
    const lote = (await screen.findByLabelText('Lote')) as HTMLSelectElement
    await waitFor(() => expect(lote.value).toBe('1000'))
    expect(screen.queryByLabelText('Quantidade')).toBeNull()
    expect(screen.queryByLabelText('Largura (cm)')).toBeNull()
    await waitFor(() => expect(preco()).toMatch(/R\$\s120,00/))
  })

  test('busca sem acento e Enter escolhe o produto', async () => {
    instalarApi()
    montar()
    const busca = await screen.findByLabelText('Buscar produto')
    await screen.findByText('Cavalete')
    fireEvent.change(busca, { target: { value: 'cartao de visita' } })
    expect(screen.queryByText('Cavalete')).toBeNull()
    fireEvent.keyDown(busca, { key: 'Enter' })
    expect(await screen.findByText('Produção própria')).toBeTruthy()
    expect(campo('Largura (cm)').value).toBe('9')
  })

  test('Adesivo de recorte 300×200: aviso de faixas emendadas', async () => {
    instalarApi()
    montar()
    await escolher('Adesivo de recorte Vinil recorte azul comercial')
    fireEvent.change(campo('Largura (cm)'), { target: { value: '300' } })
    fireEvent.change(campo('Altura (cm)'), { target: { value: '200' } })
    expect(await screen.findByText(/faixas emendadas/)).toBeTruthy()
    expect(screen.getByLabelText('Instalação (R$)')).toBeTruthy()
  })
  test('acabamento: o placeholder da quantidade mostra a sugestão do motor (Ilhós em 100×100 = 8)', async () => {
    instalarApi()
    montar()
    await escolher('Banner')
    fireEvent.change(campo('Largura (cm)'), { target: { value: '100' } })
    fireEvent.change(campo('Altura (cm)'), { target: { value: '100' } })
    fireEvent.click(await screen.findByLabelText('Ilhós'))
    await waitFor(() => expect(campo('Quantidade de Ilhós').placeholder).toBe('8'))
    await waitFor(() => expect(screen.getByLabelText('Ilhós').closest('.fi-acab')?.textContent).toMatch(/\+ R\$\s\d+,\d\d/))
  })

  test('lista agrupada por categoria e filtro de categoria reduz a lista', async () => {
    instalarApi()
    montar()
    await screen.findByText('Cavalete')
    const grupos = (): string[] => Array.from(document.querySelectorAll('.sim-grupo')).map((g) => g.textContent ?? '')
    expect(grupos()[0]).toBe('Adesivos')
    expect(grupos()).toContain('Lonas')
    fireEvent.click(screen.getByRole('button', { name: 'Lonas' }))
    expect(grupos()).toEqual(['Lonas'])
    expect(screen.queryByText('Cavalete')).toBeNull()
    expect(screen.getByText('Lona fosca')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    expect(screen.getByText('Cavalete')).toBeTruthy()
  })

  test('coluna de preço: por m², lucro e selo de aproveitamento', async () => {
    instalarApi()
    montar()
    await escolher('Placa PVC + adesivo impresso')
    fireEvent.change(campo('Quantidade'), { target: { value: '4' } })
    fireEvent.change(campo('Largura (cm)'), { target: { value: '60' } })
    fireEvent.change(campo('Altura (cm)'), { target: { value: '40' } })
    await waitFor(() => expect(preco()).toMatch(/R\$\s240,00/))
    expect(screen.getByTestId('preco-m2').textContent).toMatch(/R\$\s250,00/)
    expect(screen.getByTestId('preco-unitario').textContent).toMatch(/R\$\s60,00/)
    expect(screen.getByText(/^\d+% usado$/)).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Detalhe do custo' })).toBeTruthy()
  })

  test('lucro: % rotulado "do preço"; preço alvo abaixo do material mostra alerta', async () => {
    instalarApi()
    montar()
    await escolher('Cavalete')
    await waitFor(() => expect(preco()).toMatch(/R\$\s250,00/))
    const caixa = (): HTMLElement => document.querySelector('.sim-mo') as HTMLElement
    expect(caixa().textContent).toMatch(/· \d+% do preço/)
    expect(caixa().querySelector('.alerta')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Preço alvo (R$)' }))
    fireEvent.change(screen.getByLabelText('Preço alvo (R$)'), { target: { value: '10' } })
    await waitFor(() => expect(caixa().querySelector('.alerta')).not.toBeNull())
    expect(caixa().textContent).toContain('abaixo do custo')
  })

  test('trocar o filtro volta o destaque ao primeiro item e Enter escolhe', async () => {
    instalarApi()
    montar()
    const busca = await screen.findByLabelText('Buscar produto')
    await screen.findByText('Cavalete')
    for (let i = 0; i < 10; i++) fireEvent.keyDown(busca, { key: 'ArrowDown' })
    fireEvent.click(screen.getByRole('button', { name: 'Lonas' }))
    expect(document.querySelectorAll('.sim-lista tr.dest').length).toBe(1)
    fireEvent.keyDown(busca, { key: 'Enter' })
    await waitFor(() => expect(document.querySelectorAll('.sim-lista tr.sel').length).toBe(1))
  })
})
