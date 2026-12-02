// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { hojeLocal, linkWhatsapp } from '../../src/shared/orcamento'
import type { Cliente, ItemListaOrcamento } from '../../src/shared/orcamento'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Clientes from '../../src/renderer/src/telas/Clientes'

function diasAtras(n: number): string {
  const [a, m, d] = hojeLocal().split('-').map(Number)
  const x = new Date(a, m - 1, d - n)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
type CliLista = Cliente & { orcamentos: number }
const base = { documento: '', rua: '', numero: '', bairro: '', cidade: '' }
const clientes: CliLista[] = [
  { ...base, id: 1, nome: 'Auto Peças Central', telefone: '(67) 3321-4410', orcamentos: 1 },
  { ...base, id: 2, nome: 'Érika Vilhalva', telefone: '(67) 99812-4410', documento: '123.456.789-00', rua: 'R. das Garças', numero: '88', bairro: 'Coophavila II', cidade: 'Campo Grande', orcamentos: 3 },
  { ...base, id: 3, nome: 'Igreja Nova Vida', telefone: '', orcamentos: 0 },
]
function orc(extra: Partial<ItemListaOrcamento>): ItemListaOrcamento {
  return {
    id: 10, os: 971, data: diasAtras(2), clienteId: 2, clienteNome: 'Érika Vilhalva', telefone: '(67) 99812-4410', atendente: 'Josevaldo',
    status: 'aguardando', total: 13000, resumoItens: 'Cartão de visita 4x4', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30,
    ...extra,
  } as ItemListaOrcamento
}
const historico: ItemListaOrcamento[] = [
  orc({ id: 10, os: 971 }),
  orc({ id: 11, os: 958, status: 'entregue', total: 22000, resumoItens: 'Banner', data: diasAtras(60), aprovadoEm: `${diasAtras(58)}T12:00:00` }),
  orc({ id: 12, os: 887, status: 'cancelado', total: 46000, resumoItens: 'Placa PVC' }),
]

let salvarCliente = vi.fn()
let semelhante = vi.fn()
let duplicar = vi.fn()
let abrirWhatsapp = vi.fn()
function instalar(): void {
  salvarCliente = vi.fn(async (c: Cliente) => ({ ok: true, valor: c.id ?? 9 }))
  semelhante = vi.fn(async () => ({ ok: true, valor: null }))
  duplicar = vi.fn(async () => ({ ok: true, valor: 99 }))
  abrirWhatsapp = vi.fn(async () => ({ ok: true, valor: undefined }))
  ;(window as unknown as { api: unknown }).api = {
    listarClientes: vi.fn(async () => ({ ok: true, valor: clientes.map((c) => ({ ...c })) })),
    orcamentosDoCliente: vi.fn(async (id: number) => ({ ok: true, valor: id === 2 ? historico : [] })),
    salvarCliente, clienteSemelhante: (...a: unknown[]) => semelhante(...a), duplicarOrcamento: duplicar,
  }
  ;(window as unknown as { sistema: unknown }).sistema = { abrirWhatsapp }
}
afterEach(() => {
  cleanup()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
})

async function montar(onAbrir = vi.fn(), onNovoOrcamento = vi.fn()): Promise<void> {
  render(<AvisoProvider><Clientes onAbrir={onAbrir} onNovoOrcamento={onNovoOrcamento} /></AvisoProvider>)
  await within(tabela()).findByText('Auto Peças Central')
}
const tabela = (): HTMLElement => screen.getByRole('table', { name: 'Clientes' })
const clicar = (nome: string): boolean => fireEvent.click(within(tabela()).getByText(nome))
const nomesLista = (): string[] => within(tabela()).getAllByRole('row').slice(1).map((r) => r.querySelector('td .nome')?.textContent ?? '').filter(Boolean)
const ficha = (): HTMLElement => screen.getByTestId('ficha')
const linhaHist = (os: string): HTMLElement => screen.getByRole('button', { name: new RegExp(`^${os}`) }).closest('li') as HTMLElement
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

describe('Clientes', () => {
  test('busca sem acento por nome, por dígitos do telefone e do documento', async () => {
    instalar()
    await montar()
    expect(nomesLista()).toEqual(['Auto Peças Central', 'Érika Vilhalva', 'Igreja Nova Vida'])
    const busca = screen.getByRole('searchbox')
    fireEvent.change(busca, { target: { value: 'erika' } })
    expect(nomesLista()).toEqual(['Érika Vilhalva'])
    fireEvent.change(busca, { target: { value: '3321 4410' } })
    expect(nomesLista()).toEqual(['Auto Peças Central'])
    fireEvent.change(busca, { target: { value: '33214410' } })
    expect(nomesLista()).toEqual(['Auto Peças Central'])
    fireEvent.change(busca, { target: { value: '123.456' } })
    expect(nomesLista()).toEqual(['Érika Vilhalva'])
    fireEvent.change(busca, { target: { value: 'zzz' } })
    expect(screen.getByText('Nada encontrado para “zzz”')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
    expect((busca as HTMLInputElement).value).toBe('')
  })

  test('ficha e números do cliente selecionado', async () => {
    instalar()
    await montar()
    clicar('Érika Vilhalva')
    await within(ficha()).findByText('R$ 350,00') // 130 + 220; o cancelado não conta
    expect(within(ficha()).getByText('(67) 99812-4410')).toBeTruthy()
    expect(within(ficha()).getByText('123.456.789-00')).toBeTruthy()
    expect(within(ficha()).getByText('R. das Garças, 88 · Coophavila II · Campo Grande')).toBeTruthy()
    expect(within(ficha()).getByText('R$ 220,00')).toBeTruthy()
    expect(within(ficha()).getByText('1 de 2')).toBeTruthy()
  })

  test('lista agrupada pela primeira letra sem acento', async () => {
    instalar()
    await montar()
    const letras = within(tabela()).getAllByRole('rowheader').map((c) => c.textContent)
    expect(letras).toEqual(['A', 'E', 'I'])
  })

  test('perfil: cliente desde, % aprovado e cancelado riscado', async () => {
    instalar()
    await montar()
    clicar('Érika Vilhalva')
    const [a, m] = diasAtras(60).split('-').map(Number)
    expect(await within(ficha()).findByText(`cliente desde ${MES[m - 1]} de ${a} · 3 orçamentos`)).toBeTruthy()
    expect(within(ficha()).getByText('63% do valor orçado')).toBeTruthy() // 220 de 350
    expect(within(ficha()).getByText('em 2 orçamentos')).toBeTruthy()
    expect(within(ficha()).getByText('há 58 dias')).toBeTruthy()
    expect(within(linhaHist('887')).getByText('R$ 460,00').classList.contains('cli-riscado')).toBe(true)
    expect(within(linhaHist('971')).getByText('R$ 130,00').classList.contains('cli-riscado')).toBe(false)
  })

  test('cliente sem orçamentos: sem "cliente desde" nem % do valor orçado', async () => {
    instalar()
    await montar()
    clicar('Igreja Nova Vida')
    expect(await screen.findByText('Este cliente ainda não tem orçamentos.')).toBeTruthy()
    expect(within(ficha()).queryByText(/cliente desde/)).toBeNull()
    expect(within(ficha()).queryByText(/do valor orçado/)).toBeNull()
  })

  test('histórico: clicar abre, Duplicar abre a cópia (vencida avisa)', async () => {
    instalar()
    const onAbrir = vi.fn()
    await montar(onAbrir)
    clicar('Érika Vilhalva')
    fireEvent.click(await screen.findByRole('button', { name: /^971/ }))
    expect(onAbrir).toHaveBeenLastCalledWith(10)
    const l971 = linhaHist('971')
    expect(within(l971).getByText('Aguardando')).toBeTruthy()
    fireEvent.click(within(l971).getByRole('button', { name: 'Duplicar' }))
    await waitFor(() => expect(onAbrir).toHaveBeenLastCalledWith(99))
    expect(duplicar).toHaveBeenCalledWith(10)
    expect(onAbrir).toHaveBeenCalledTimes(2)
    // 958 é de 60 dias atrás (validade 30)
    const l958 = linhaHist('958')
    fireEvent.click(within(l958).getByRole('button', { name: 'Duplicar' }))
    await waitFor(() => expect(onAbrir).toHaveBeenLastCalledWith(99, { copiaVencida: true }))
    expect(duplicar).toHaveBeenCalledWith(11)
  })

  test('Editar salva o cliente', async () => {
    instalar()
    await montar()
    clicar('Érika Vilhalva')
    fireEvent.click(await within(ficha()).findByRole('button', { name: 'Editar' }))
    fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '(67) 98888-0000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(salvarCliente).toHaveBeenCalledTimes(1))
    expect(salvarCliente.mock.calls[0][0]).toMatchObject({ id: 2, nome: 'Érika Vilhalva', telefone: '(67) 98888-0000' })
    expect(salvarCliente.mock.calls[0][0]).not.toHaveProperty('orcamentos')
    expect(semelhante).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('novo cliente com nome repetido mostra o aviso e abre o cadastro existente', async () => {
    instalar()
    semelhante = vi.fn(async () => ({ ok: true, valor: clientes[1] }))
    await montar()
    fireEvent.click(screen.getByRole('button', { name: /Novo cliente/ }))
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'erika vilhalva' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText(/Já existe/)).toBeTruthy()
    expect(salvarCliente).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir cadastro existente' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(within(ficha()).getByRole('heading', { name: 'Érika Vilhalva' })).toBeTruthy()
    expect(salvarCliente).not.toHaveBeenCalled()
  })

  test('novo cliente sem repetição salva direto', async () => {
    instalar()
    await montar()
    fireEvent.click(screen.getByRole('button', { name: /Novo cliente/ }))
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Padaria Sol' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(salvarCliente).toHaveBeenCalledTimes(1))
    expect(salvarCliente.mock.calls[0][0]).toMatchObject({ id: null, nome: 'Padaria Sol' })
  })

  test('Novo orçamento abre o editor com o cliente; WhatsApp abre a conversa', async () => {
    instalar()
    const onNovo = vi.fn()
    await montar(vi.fn(), onNovo)
    clicar('Érika Vilhalva')
    fireEvent.click(await within(ficha()).findByRole('button', { name: /Novo orçamento/ }))
    expect(onNovo).toHaveBeenCalledWith(expect.objectContaining({ id: 2, nome: 'Érika Vilhalva' }))
    expect(onNovo.mock.calls[0][0]).not.toHaveProperty('orcamentos')
    fireEvent.click(within(ficha()).getByRole('button', { name: /WhatsApp/ }))
    await waitFor(() => expect(abrirWhatsapp).toHaveBeenCalledWith(linkWhatsapp('(67) 99812-4410', '')))
  })

  test('WhatsApp sem telefone avisa e não abre', async () => {
    instalar()
    await montar()
    clicar('Igreja Nova Vida')
    fireEvent.click(await within(ficha()).findByRole('button', { name: /WhatsApp/ }))
    expect(await screen.findByText('Informe o WhatsApp do cliente com DDD')).toBeTruthy()
    expect(abrirWhatsapp).not.toHaveBeenCalled()
  })

  test('falha ao carregar a lista não mostra o texto de vazio', async () => {
    instalar()
    ;(window.api as unknown as { listarClientes: unknown }).listarClientes = vi.fn(async () => ({ ok: false, erro: 'falhou' }))
    render(<AvisoProvider><Clientes onAbrir={vi.fn()} onNovoOrcamento={vi.fn()} /></AvisoProvider>)
    await screen.findByText('falhou')
    expect(screen.queryByText(/Nenhum cliente/)).toBeNull()
  })
})
