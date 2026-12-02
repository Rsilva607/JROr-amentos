// @vitest-environment jsdom
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { calcularItem } from '../../src/shared/motor/item'
import type { ItemEntrada } from '../../src/shared/motor/item'
import type { Produto } from '../../src/shared/motor/tipos'
import { seedParaCadastro } from '../../src/shared/seed'
import type { SeedJson } from '../../src/shared/seed'
import { hojeLocal, itemDoCalculo, orcamentoVazio } from '../../src/shared/orcamento'
import type { Cliente, ItemListaOrcamento, ItemOrcamento, Orcamento } from '../../src/shared/orcamento'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Orcamento_ from '../../src/renderer/src/telas/Orcamento'
import Orcamentos from '../../src/renderer/src/telas/Orcamentos'

const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(seed)
const produtos = [...cad.produtos.values()] as Produto[]
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
function cavalete(): ItemOrcamento {
  const p = produtos.find((x) => x.nome === 'Cavalete') as Produto
  const entrada = { ...vazio, produtoId: p.id, larguraCm: 70, alturaCm: 100 }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), p)
}
const equipe = [{ id: 1, nome: 'Josevaldo', ativo: true }]
const msgConflito = 'Este orçamento foi alterado em outro computador. Reabra para ver a versão atual.'

function salvo(extra: Partial<Orcamento> = {}): Orcamento {
  return { ...orcamentoVazio(seed.configOrcamento, 'Josevaldo', hojeLocal()), id: 1, os: 958, versao: 1, itens: [cavalete()], ...extra }
}

let salvar = vi.fn()
let mudarStatus = vi.fn()
let registrarEnvio = vi.fn()
let semelhante = vi.fn()
let materiais: unknown[] = []
function instalarApi(orc: Orcamento, clientes: Cliente[] = []): void {
  materiais = seed.materiais
  const ok = (valor: () => unknown) => vi.fn(async () => ({ ok: true, valor: valor() }))
  salvar = vi.fn(async (o: Orcamento) => ({ ok: true, valor: { id: o.id ?? 1, os: o.os ?? 958, versao: o.versao + 1, clienteId: o.cliente.id } }))
  mudarStatus = vi.fn(async (_id: number, _para: string, versao: number) => ({ ok: true, valor: { versao: versao + 1 } }))
  registrarEnvio = vi.fn(async () => ({ ok: true, valor: undefined }))
  semelhante = vi.fn(async () => ({ ok: true, valor: null }))
  ;(window as unknown as { api: unknown }).api = {
    listarProdutos: ok(() => produtos), listarMateriais: vi.fn(async () => ({ ok: true, valor: materiais })),
    listarAcabamentos: ok(() => seed.acabamentos),
    listarCategorias: ok(() => []), lerConfig: ok(() => seed.config), lerConfigOrcamento: ok(() => seed.configOrcamento), listarEquipe: ok(() => equipe),
    buscarClientes: vi.fn(async (t: string) => ({ ok: true, valor: clientes.filter((c) => c.nome.toLowerCase().includes(t.toLowerCase())) })),
    salvarOrcamento: salvar, mudarStatus, registrarEnvio, clienteSemelhante: semelhante,
    lerOrcamento: vi.fn(async () => ({ ok: true, valor: orc })),
    listarOrcamentos: vi.fn(async () => ({ ok: true, valor: [] })),
    alternarFavorito: ok(() => undefined),
  }
  ;(window as unknown as { sistema: unknown }).sistema = {
    salvarPdfCliente: vi.fn(async () => ({ ok: true, valor: 'C:\\pdf\\Orcamento-958.pdf' })),
    abrirWhatsapp: vi.fn(async () => ({ ok: true, valor: undefined })), abrirArquivo: vi.fn(), escolherAnexo: vi.fn(),
    pdfPronto: vi.fn(), definirAlteracoes: vi.fn(),
  }
}
afterEach(() => {
  cleanup()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
})

async function montar(props: { copiaVencida?: boolean } = {}): Promise<void> {
  render(<AvisoProvider><Orcamento_ id={1} {...props} /></AvisoProvider>)
  await screen.findByLabelText('Nome')
}
const campo = (r: string): HTMLInputElement => screen.getByLabelText(r) as HTMLInputElement
const botao = (nome: string | RegExp): HTMLButtonElement => screen.getByRole('button', { name: nome }) as HTMLButtonElement

describe('status na tela de orçamento', () => {
  test('aguardando mostra Cancelar e Aprovado; aprovar chama mudarStatus e mostra Em produção', async () => {
    instalarApi(salvo())
    await montar()
    expect(botao('Cancelar pedido')).toBeTruthy()
    fireEvent.click(botao(/Aprovado — iniciar produção/))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(1, 'producao', 1))
    expect(await screen.findByText('Em produção')).toBeTruthy()
    expect(botao('Voltar para aguardando')).toBeTruthy()
    expect(botao('Entregue')).toBeTruthy()
    expect(salvar).not.toHaveBeenCalled()
  })

  test('aprovar com alterações salva antes', async () => {
    instalarApi(salvo())
    await montar()
    fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
    fireEvent.click(botao(/Aprovado — iniciar produção/))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledTimes(1))
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(mudarStatus.mock.invocationCallOrder[0])
    expect(mudarStatus).toHaveBeenCalledWith(1, 'producao', 2)
  })

  test('aprovar vencido pergunta; "Recalcular e aprovar" recalcula e depois aprova', async () => {
    instalarApi(salvo({ data: '2026-01-01' }))
    await montar()
    fireEvent.click(botao(/Aprovado — iniciar produção/))
    const pergunta = await screen.findByRole('dialog', { name: /vencido/i })
    expect(within(pergunta).getByRole('button', { name: 'Aprovar como está' })).toBeTruthy()
    expect(within(pergunta).getByRole('button', { name: 'Voltar' })).toBeTruthy()
    expect(mudarStatus).not.toHaveBeenCalled()
    // custo da lona sobe: o recálculo muda o preço
    materiais = (JSON.parse(JSON.stringify(seed.materiais)) as { nome: string; custoCompra: number }[]).map((m) => (m.nome === 'Lona brilho' ? { ...m, custoCompra: 3500 } : m))
    fireEvent.click(within(pergunta).getByRole('button', { name: 'Recalcular e aprovar' }))
    const dif = await screen.findByRole('dialog', { name: /Recalcular/ })
    expect(mudarStatus).not.toHaveBeenCalled()
    fireEvent.click(within(dif).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledTimes(1))
    // o recálculo é uma alteração: foi salvo antes de aprovar
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(mudarStatus.mock.invocationCallOrder[0])
    expect(await screen.findByText('Em produção')).toBeTruthy()
  })

  test('aprovar vencido: "Voltar" desiste e "Aprovar como está" aprova sem recalcular', async () => {
    instalarApi(salvo({ data: '2026-01-01' }))
    await montar()
    fireEvent.click(botao(/Aprovado — iniciar produção/))
    fireEvent.click(within(await screen.findByRole('dialog', { name: /vencido/i })).getByRole('button', { name: 'Voltar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(mudarStatus).not.toHaveBeenCalled()
    fireEvent.click(botao(/Aprovado — iniciar produção/))
    fireEvent.click(within(await screen.findByRole('dialog', { name: /vencido/i })).getByRole('button', { name: 'Aprovar como está' }))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(1, 'producao', 1))
  })

  test('conflito ao mudar status mostra a mensagem e mantém a tela', async () => {
    instalarApi(salvo())
    await montar()
    mudarStatus.mockImplementationOnce(async () => ({ ok: false, erro: msgConflito }))
    fireEvent.click(botao(/Aprovado — iniciar produção/))
    expect((await screen.findByRole('alert')).textContent).toContain(msgConflito)
    expect(screen.getByText('Aguardando')).toBeTruthy()
    expect(botao(/Aprovado — iniciar produção/)).toBeTruthy()
  })

  test('cancelar pede confirmação; cancelado mostra Reabrir', async () => {
    instalarApi(salvo())
    await montar()
    fireEvent.click(botao('Cancelar pedido'))
    const dlg = await screen.findByRole('dialog')
    expect(mudarStatus).not.toHaveBeenCalled()
    fireEvent.click(within(dlg).getByRole('button', { name: 'Cancelar pedido' }))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(1, 'cancelado', 1))
    expect(await screen.findByRole('button', { name: 'Reabrir' })).toBeTruthy()
    // Cancelado vira pílula cinza no lugar das etapas
    expect(document.querySelector('.etapas')).toBeNull()
    expect(document.querySelector('.pilula-canc')?.textContent).toBe('Cancelado')
  })

  test('com animação: o pedido vai ao banco na confirmação, o botão queima e só depois a tela mostra cancelado', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    try {
      instalarApi(salvo())
      await montar()
      fireEvent.click(botao('Cancelar pedido'))
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar pedido' }))
      expect(document.querySelector('.fogo.queimando')).toBeTruthy()
      await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(1, 'cancelado', 1))
      // durante a queima os outros status ficam travados
      expect(botao(/Aprovado — iniciar produção/).disabled).toBe(true)
      fireEvent.click(botao(/Aprovado — iniciar produção/))
      await new Promise((r) => setTimeout(r, 800))
      expect(screen.queryByRole('button', { name: 'Reabrir' })).toBeNull()
      expect(mudarStatus).toHaveBeenCalledTimes(1)
      expect(await screen.findByRole('button', { name: 'Reabrir' }, { timeout: 2000 })).toBeTruthy()
      expect(mudarStatus).toHaveBeenCalledTimes(1)
    } finally { vi.unstubAllGlobals() }
  })

  test('cancelar com alterações salva na confirmação; sair da tela durante a queima não grava mais nada', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    try {
      instalarApi(salvo())
      await montar()
      fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
      fireEvent.click(botao('Cancelar pedido'))
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar pedido' }))
      await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(1, 'cancelado', 2))
      expect(salvar).toHaveBeenCalledTimes(1)
      cleanup()   // ex.: Ctrl+N e "Sair sem salvar" no meio da queima
      await new Promise((r) => setTimeout(r, 1800))
      expect(salvar).toHaveBeenCalledTimes(1)
      expect(mudarStatus).toHaveBeenCalledTimes(1)
    } finally { vi.unstubAllGlobals() }
  })

  test('erro ao cancelar com animação: a queima para, o aviso aparece e o botão volta', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    try {
      instalarApi(salvo())
      await montar()
      mudarStatus.mockImplementationOnce(async () => ({ ok: false, erro: msgConflito }))
      fireEvent.click(botao('Cancelar pedido'))
      fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar pedido' }))
      expect((await screen.findByRole('alert')).textContent).toContain(msgConflito)
      await waitFor(() => expect(document.querySelector('.fogo.queimando')).toBeNull())
      expect(botao(/Aprovado — iniciar produção/).disabled).toBe(false)
      expect(screen.getByText('Aguardando')).toBeTruthy()
    } finally { vi.unstubAllGlobals() }
  })

  test('orçamento que não carregou: mostra o erro (não o "carregando") e "Tentar de novo" carrega', async () => {
    instalarApi(salvo())
    const api = (window as unknown as { api: { lerOrcamento: ReturnType<typeof vi.fn> } }).api
    api.lerOrcamento.mockImplementationOnce(async () => ({ ok: false, erro: 'SQLITE_BUSY: database is locked' }))
    render(<AvisoProvider><Orcamento_ id={1} /></AvisoProvider>)
    expect(await screen.findByText('O orçamento não abriu')).toBeTruthy()
    expect(document.querySelector('.carregando')).toBeNull()
    fireEvent.click(within(screen.getByText('O orçamento não abriu').closest('.erro-bloco') as HTMLElement).getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByLabelText('Nome')).toBeTruthy()
    expect(screen.queryByText('O orçamento não abriu')).toBeNull()
  })

  test('Entregue pede confirmação antes de mudar o status', async () => {
    instalarApi(salvo({ status: 'producao' }))
    await montar()
    fireEvent.click(botao('Entregue'))
    const dlg = await screen.findByRole('dialog')
    expect(mudarStatus).not.toHaveBeenCalled()
    fireEvent.click(within(dlg).getByRole('button', { name: 'Voltar' }))
    expect(mudarStatus).not.toHaveBeenCalled()
    fireEvent.click(botao('Entregue'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar entrega' }))
    await waitFor(() => expect(mudarStatus).toHaveBeenCalledWith(1, 'entregue', 1))
  })

  test('entregue mostra só o texto com a data', async () => {
    instalarApi(salvo({ status: 'entregue', entregueEm: '2026-10-25T15:00:00.000Z' }))
    await montar()
    expect(await screen.findByText('Entregue em 25/10/2026')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
  })

  test('faixa de vencido aparece só quando vencido', async () => {
    instalarApi(salvo({ data: '2026-01-01' }))
    await montar()
    expect(screen.getByText(/Este orçamento venceu em 31\/01\/2026/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Recalcular com custos atuais' }).length).toBe(2)
    cleanup()
    instalarApi(salvo())
    await montar()
    expect(screen.queryByText(/Este orçamento venceu/)).toBeNull()
    cleanup()
    instalarApi(salvo({ data: '2026-01-01', status: 'producao' }))
    await montar()
    expect(screen.queryByText(/Este orçamento venceu/)).toBeNull()
  })

  test('cópia de um orçamento vencido mostra o aviso com Recalcular', async () => {
    instalarApi(salvo())
    await montar({ copiaVencida: true })
    expect(screen.getByText(/Cópia de um orçamento vencido — confira os preços/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Recalcular com custos atuais' }).length).toBe(2)
  })

  test('PDF salvo chama registrarEnvio', async () => {
    instalarApi(salvo())
    await montar()
    fireEvent.click(botao(/^PDF do cliente/))
    await screen.findByText('PDF salvo')
    expect(registrarEnvio).toHaveBeenCalledWith(1)
  })

  test('WhatsApp aberto chama registrarEnvio', async () => {
    instalarApi(salvo({ cliente: { id: null, nome: 'Erika', documento: '', telefone: '(67) 99812-4410', rua: '', numero: '', bairro: '', cidade: '' } }))
    await montar()
    fireEvent.click(botao('WhatsApp'))
    await waitFor(() => expect(registrarEnvio).toHaveBeenCalledWith(1))
  })

  test('cliente semelhante: aparece a sugestão e "Usar este cadastro" preenche id e dados', async () => {
    const erika: Cliente = { id: 7, nome: 'Érika Vilhalva', documento: '123', telefone: '(67) 99812-4410', rua: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Campo Grande' }
    instalarApi(salvo())
    semelhante.mockImplementation(async () => ({ ok: true, valor: erika }))
    await montar()
    fireEvent.change(campo('Nome'), { target: { value: 'Erika Vilhalva' } })
    fireEvent.blur(campo('Nome'))
    const sug = await screen.findByText(/Já existe/)
    expect(sug.textContent).toContain('Érika Vilhalva')
    expect(sug.textContent).toContain('(67) 99812-4410')
    expect(semelhante).toHaveBeenCalledWith('Erika Vilhalva', null)
    fireEvent.click(botao('Usar este cadastro'))
    expect(campo('Nome').value).toBe('Érika Vilhalva')
    expect(campo('WhatsApp').value).toBe('(67) 99812-4410')
    expect(screen.queryByText(/Já existe/)).toBeNull()
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect((salvar.mock.calls[0][0] as Orcamento).cliente).toMatchObject({ id: 7, rua: 'Rua A' })
  })
})

describe('filtros da lista de orçamentos', () => {
  const base = { clienteId: null, telefone: '', resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30, atendente: 'Josevaldo', total: 1000 }
  const lista: ItemListaOrcamento[] = [
    { ...base, id: 3, os: 983, data: '2026-10-27', clienteNome: 'Erika Vilhalva', status: 'aguardando' },
    { ...base, id: 2, os: 982, data: '2026-10-26', clienteNome: 'Grupo Gaúcho', status: 'producao' },
    { ...base, id: 1, os: 981, data: '2026-10-20', clienteNome: 'Mercado Sol', status: 'entregue' },
  ]
  test('filtro Em produção na lista mostra só os de produção', async () => {
    ;(window as unknown as { api: unknown }).api = { listarOrcamentos: vi.fn(async () => ({ ok: true, valor: lista })), duplicarOrcamento: vi.fn(), lerOrcamento: vi.fn(async () => ({ ok: true, valor: { itens: [] } })) }
    render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={vi.fn()} /></AvisoProvider>)
    await within(screen.getByRole('table', { name: 'Orçamentos' })).findByText('Erika Vilhalva')
    const linhas = (): string[] => Array.from(document.querySelectorAll('tbody tr')).map((tr) => tr.textContent ?? '')
    expect(linhas()).toHaveLength(3)
    fireEvent.click(botao('Em produção'))
    expect(linhas()).toHaveLength(1)
    expect(linhas()[0]).toContain('Grupo Gaúcho')
    expect(botao('Em produção').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(botao('Cancelados'))
    expect(linhas()).toHaveLength(0)
    fireEvent.click(botao('Todos'))
    expect(linhas()).toHaveLength(3)
  })

  test('duplicar um orçamento antigo já entregue também avisa', async () => {
    const velho = { ...lista[2], data: '2026-01-01' }
    const duplicar = vi.fn(async () => ({ ok: true, valor: 9 }))
    ;(window as unknown as { api: unknown }).api = { listarOrcamentos: vi.fn(async () => ({ ok: true, valor: [velho] })), duplicarOrcamento: duplicar, lerOrcamento: vi.fn(async () => ({ ok: true, valor: { itens: [] } })) }
    const onAbrir = vi.fn()
    render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={onAbrir} /></AvisoProvider>)
    await within(screen.getByRole('table', { name: 'Orçamentos' })).findByText('Mercado Sol')
    fireEvent.click(botao('Duplicar'))
    await waitFor(() => expect(onAbrir).toHaveBeenCalledWith(9, { copiaVencida: true }))
  })

  test('duplicar um orçamento vencido abre a cópia avisando que era vencido', async () => {
    const velho = { ...lista[0], data: '2026-01-01' }
    const duplicar = vi.fn(async () => ({ ok: true, valor: 9 }))
    ;(window as unknown as { api: unknown }).api = { listarOrcamentos: vi.fn(async () => ({ ok: true, valor: [velho] })), duplicarOrcamento: duplicar, lerOrcamento: vi.fn(async () => ({ ok: true, valor: { itens: [] } })) }
    const onAbrir = vi.fn()
    render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={onAbrir} /></AvisoProvider>)
    await within(screen.getByRole('table', { name: 'Orçamentos' })).findByText('Erika Vilhalva')
    fireEvent.click(botao('Duplicar'))
    await waitFor(() => expect(onAbrir).toHaveBeenCalledWith(9, { copiaVencida: true }))
  })
})
