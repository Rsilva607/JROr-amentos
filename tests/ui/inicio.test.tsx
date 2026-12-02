// @vitest-environment jsdom
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SeedJson } from '../../src/shared/seed'
import { linkWhatsapp } from '../../src/shared/orcamento'
import type { ItemListaOrcamento } from '../../src/shared/orcamento'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Inicio from '../../src/renderer/src/telas/Inicio'

const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cfg = { ...seed.configOrcamento, diasParado: 3 }

function diasAtras(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function item(extra: Partial<ItemListaOrcamento> & { versao?: number }): ItemListaOrcamento {
  return {
    id: 1, os: 900, data: diasAtras(1), clienteId: 1, clienteNome: 'Cliente', telefone: '(67) 99999-1111', atendente: 'Josevaldo',
    status: 'aguardando', total: 10000, resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30, versao: 1,
    ...extra,
  } as ItemListaOrcamento
}
// diasParado = 3: rosa passa de 6 dias
const lista: ItemListaOrcamento[] = [
  item({ id: 1, os: 971, clienteNome: 'Erika Vilhalva', resumoItens: 'Cartão 4x4', data: diasAtras(9), ultimoEnvio: `${diasAtras(8)}T12:00:00`, total: 13000 }),
  item({ id: 2, os: 975, clienteNome: 'Auto Peças Central', resumoItens: 'Adesivo', data: diasAtras(5), total: 125500 }),
  item({ id: 3, os: 962, clienteNome: 'Mercado Bom Preço', resumoItens: 'Fachada', data: diasAtras(13), total: 148000 }),
  item({ id: 4, os: 980, clienteNome: 'Recente', data: diasAtras(1) }),
  item({ id: 5, os: 976, clienteNome: 'Dra. Paula', status: 'producao', resumoItens: 'Placa PVC', aprovadoEm: `${diasAtras(2)}T12:00:00`, total: 20000, versao: 4 }),
  item({ id: 6, os: 973, clienteNome: 'Grupo Guri', status: 'producao', resumoItens: '47 camisetas', aprovadoEm: `${diasAtras(5)}T12:00:00`, total: 30000, versao: 2 }),
]

let mudarStatus = vi.fn()
let registrarEnvio = vi.fn()
let abrirWhatsapp = vi.fn()
let listar = vi.fn()
function instalar(itens: ItemListaOrcamento[]): void {
  listar = vi.fn(async () => ({ ok: true, valor: itens.map((o) => ({ ...o })) }))
  mudarStatus = vi.fn(async (i: number, p: string, v: number) => {
    const o = itens.find((x) => x.id === i)
    if (o) o.status = p as ItemListaOrcamento['status']
    return { ok: true, valor: { versao: v + 1 } }
  })
  registrarEnvio = vi.fn(async () => ({ ok: true, valor: undefined }))
  abrirWhatsapp = vi.fn(async () => ({ ok: true, valor: undefined }))
  ;(window as unknown as { api: unknown }).api = {
    listarOrcamentos: listar,
    lerOrcamento: vi.fn(async (id: number) => ({ ok: true, valor: { versao: (itens.find((i) => i.id === id) as unknown as { versao: number }).versao } })),
    lerConfigOrcamento: vi.fn(async () => ({ ok: true, valor: cfg })), mudarStatus, registrarEnvio,
  }
  ;(window as unknown as { sistema: unknown }).sistema = { abrirWhatsapp }
}
afterEach(() => {
  cleanup()
  localStorage.clear()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
})

async function montar(onAbrir = vi.fn()): Promise<void> {
  render(<AvisoProvider><Inicio onNovo={vi.fn()} onAbrir={onAbrir} /></AvisoProvider>)
  await screen.findByText('Para chamar hoje')
  await waitFor(() => expect(screen.queryByText('Nenhum orçamento parado')).toBeNull())
}
const numeroOs = (el: Element): string | undefined => el.querySelector('.ini-num, .ini-os')?.textContent?.replace(/\D/g, '')
const linha = (os: number): HTMLElement => screen.getAllByRole('listitem').find((li) => numeroOs(li) === String(os)) as HTMLElement
const secao = (titulo: string): HTMLElement => screen.getByText(titulo, { selector: 'h3' }).closest('section') as HTMLElement
const ordem = (s: HTMLElement): (string | undefined)[] => within(s).getAllByRole('listitem').map(numeroOs)

describe('Início', () => {
  test('título Início (sem saudação) e os 4 números', async () => {
    localStorage.setItem('jr.atendente', 'Josevaldo')
    instalar(lista)
    await montar()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Início')
    const kpi = (r: string): HTMLElement => screen.getByText(r, { selector: '.lbl' }).closest('.cartao-num') as HTMLElement
    expect(within(kpi('Aguardando resposta')).getByText('4')).toBeTruthy()
    expect(within(kpi('Aguardando resposta')).getByText(/R\$ 2\.965,00/)).toBeTruthy()
    expect(within(kpi('Parados há mais de 3 dias')).getByText('3')).toBeTruthy()
    expect(within(kpi('Em produção')).getByText('2')).toBeTruthy()
    expect(within(kpi('Em produção')).getByText('o mais antigo: há 5 dias')).toBeTruthy()
  })

  test('parados: total em reais no cabeçalho; produção mostra há quantos dias foi aprovado', async () => {
    instalar(lista)
    await montar()
    expect(secao('Para chamar hoje').querySelector('.ini-total')?.textContent).toBe('R$ 2.865,00 parados')
    expect(within(linha(976)).getByText('há 2 dias')).toBeTruthy()
    expect(within(linha(973)).getByText('há 5 dias')).toBeTruthy()
    expect(within(linha(962)).getByText('962')).toBeTruthy()
  })

  test('parados: mais parados primeiro; pílula rosa passado o dobro, amarela antes', async () => {
    instalar(lista)
    await montar()
    expect(ordem(secao('Para chamar hoje'))).toEqual(['962', '971', '975'])
    expect(within(linha(962)).getByText('13 dias').className).toContain('forte')
    expect(within(linha(971)).getByText('8 dias').className).toContain('forte')
    expect(within(linha(975)).getByText('5 dias').className).not.toContain('forte')
    expect(within(linha(971)).getByText(/enviado/).textContent).toMatch(/Cartão 4x4 · enviado \d\d\/\d\d/)
    expect(within(linha(975)).getByText(/criado/).textContent).toMatch(/Adesivo · criado \d\d\/\d\d/)
  })

  test('Chamar abre o WhatsApp com a mensagem de retorno e registra o envio', async () => {
    instalar(lista)
    await montar()
    fireEvent.click(within(linha(971)).getByRole('button', { name: /Chamar/ }))
    const msg = cfg.mensagemRetorno.replace('{cliente}', 'Erika').replace('{os}', '971').replace('{total}', 'R$ 130,00')
    await waitFor(() => expect(registrarEnvio).toHaveBeenCalledWith(1))
    expect(abrirWhatsapp).toHaveBeenCalledWith(linkWhatsapp('(67) 99999-1111', msg))
  })

  test('Chamar sem telefone avisa e não registra', async () => {
    instalar([item({ id: 9, os: 990, data: diasAtras(10), telefone: '' })])
    await montar()
    fireEvent.click(screen.getByRole('button', { name: /Chamar/ }))
    expect(await screen.findByText('Informe o WhatsApp do cliente com DDD')).toBeTruthy()
    expect(abrirWhatsapp).not.toHaveBeenCalled()
    expect(registrarEnvio).not.toHaveBeenCalled()
  })

  test('produção: mais antigos primeiro; Entregue chama mudarStatus com a versão e tira a linha', async () => {
    instalar(lista)
    await montar()
    expect(ordem(secao('Em produção'))).toEqual(['973', '976'])
    fireEvent.click(within(linha(976)).getByRole('button', { name: 'Entregue' }))
    const dlg = await screen.findByRole('dialog')
    expect(mudarStatus).not.toHaveBeenCalled()
    fireEvent.click(within(dlg).getByRole('button', { name: 'Confirmar entrega' }))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(5, 'entregue', 4))
    await waitFor(() => expect(linha(976)).toBeUndefined())
    expect(linha(973)).toBeTruthy()
  })

  test('clicar na linha abre o orçamento; botões da linha não abrem', async () => {
    instalar(lista)
    const onAbrir = vi.fn()
    await montar(onAbrir)
    fireEvent.click(within(linha(962)).getByText('Mercado Bom Preço'))
    expect(onAbrir).toHaveBeenCalledWith(3)
    onAbrir.mockClear()
    fireEvent.click(within(linha(971)).getByRole('button', { name: /Chamar/ }))
    expect(onAbrir).not.toHaveBeenCalled()
  })

  test('Entregue: Voltar fecha a confirmação sem mudar o status', async () => {
    instalar(lista.map((o) => ({ ...o, status: o.id === 5 || o.id === 6 ? 'producao' : o.status })))
    await montar()
    fireEvent.click(within(linha(976)).getByRole('button', { name: 'Entregue' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Voltar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mudarStatus).not.toHaveBeenCalled()
  })

  test('Chamar com clique duplo abre o WhatsApp uma vez só', async () => {
    instalar(lista)
    await montar()
    const b = within(linha(971)).getByRole('button', { name: /Chamar/ })
    fireEvent.click(b)
    fireEvent.click(b)
    await waitFor(() => expect(registrarEnvio).toHaveBeenCalledTimes(1))
    expect(abrirWhatsapp).toHaveBeenCalledTimes(1)
  })

  test('falha ao carregar não mostra os textos de vazio', async () => {
    instalar(lista)
    ;(window.api as unknown as { listarOrcamentos: unknown }).listarOrcamentos = vi.fn(async () => ({ ok: false, erro: 'falhou' }))
    render(<AvisoProvider><Inicio onNovo={vi.fn()} onAbrir={vi.fn()} /></AvisoProvider>)
    await screen.findByText('falhou')
    expect(screen.queryByText('Nenhum orçamento parado')).toBeNull()
    expect(screen.queryByText('Tudo entregue')).toBeNull()
  })

  test('listas vazias', async () => {
    instalar([])
    render(<AvisoProvider><Inicio onNovo={vi.fn()} onAbrir={vi.fn()} /></AvisoProvider>)
    const vazio = await screen.findByText('Nenhum orçamento parado')
    expect(vazio.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(screen.getByText('Tudo entregue')).toBeTruthy()
    expect(screen.getByText('Nenhum pedido em produção agora.')).toBeTruthy()
  })
})
