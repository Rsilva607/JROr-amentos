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
import { hojeLocal, itemDoCalculo, orcamentoVazio, resumir } from '../../src/shared/orcamento'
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
function item(nome: string, e: Partial<ItemEntrada>): ItemOrcamento {
  const p = produtos.find((x) => x.nome === nome)
  if (!p) throw new Error(nome)
  const entrada = { ...vazio, produtoId: p.id, ...e }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), p)
}
function avulso(descricao: string, total: number): ItemOrcamento {
  const entrada = { ...vazio, descricaoLivre: descricao, precoManual: total }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), null)
}
const cavalete = (): ItemOrcamento => item('Cavalete', { larguraCm: 70, alturaCm: 100 })
const cli: Cliente = { id: null, nome: '', documento: '', telefone: '', rua: '', numero: '', bairro: '', cidade: '' }
const equipe = [{ id: 1, nome: 'Josevaldo', ativo: true }, { id: 2, nome: 'Maria', ativo: true }]

function salvo(itens: ItemOrcamento[], extra: Partial<Orcamento> = {}): Orcamento {
  return { ...orcamentoVazio(seed.configOrcamento, 'Josevaldo', hojeLocal()), id: 1, os: 981, versao: 1, itens, ...extra }
}

let salvar = vi.fn()
let pdf = vi.fn()
let pdfInterno = vi.fn()
let zap = vi.fn()
let abrirArquivo = vi.fn()
let definirAlteracoes = vi.fn()
let materiais: unknown[] = []
function instalarApi(orcs: Orcamento[] = [], clientes: Cliente[] = []): void {
  materiais = seed.materiais
  const ok = (valor: () => unknown) => vi.fn(async () => ({ ok: true, valor: valor() }))
  salvar = vi.fn(async (o: Orcamento) => ({ ok: true, valor: { id: o.id ?? 1, os: o.os ?? 981, versao: o.versao + 1, clienteId: o.cliente.id } }))
  pdf = vi.fn(async () => ({ ok: true, valor: 'C:\\pdf\\Orcamento-981.pdf' }))
  pdfInterno = vi.fn(async () => ({ ok: true, valor: 'C:\\pdf\\OS 981 - interno.pdf' }))
  zap = vi.fn(async () => ({ ok: true, valor: undefined }))
  abrirArquivo = vi.fn(async () => ({ ok: true, valor: undefined }))
  definirAlteracoes = vi.fn()
  ;(window as unknown as { api: unknown }).api = {
    listarProdutos: ok(() => produtos), listarMateriais: vi.fn(async () => ({ ok: true, valor: materiais })),
    listarAcabamentos: ok(() => seed.acabamentos),
    listarFornecedores: ok(() => []), listarCategorias: ok(() => seed.categorias.map((c, i) => ({ id: i + 1, ativo: true, ...c }))),
    lerConfig: ok(() => seed.config), lerConfigOrcamento: ok(() => seed.configOrcamento), listarEquipe: ok(() => equipe),
    buscarClientes: vi.fn(async (t: string) => ({ ok: true, valor: clientes.filter((c) => c.nome.toLowerCase().includes(t.toLowerCase())) })),
    salvarOrcamento: salvar,
    lerOrcamento: vi.fn(async (id: number) => {
      const o = orcs.find((x) => x.id === id)
      return o ? { ok: true, valor: o } : { ok: false, erro: 'Orçamento não encontrado' }
    }),
    alternarFavorito: ok(() => undefined),
    registrarEnvio: ok(() => undefined), clienteSemelhante: ok(() => null),
  }
  ;(window as unknown as { sistema: unknown }).sistema = {
    salvarPdfCliente: pdf, salvarPdfInterno: pdfInterno, abrirWhatsapp: zap, abrirArquivo, escolherAnexo: vi.fn(async () => ({ ok: true, valor: null })), pdfPronto: vi.fn(), definirAlteracoes,
  }
}
afterEach(() => {
  cleanup()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
  try { localStorage.clear() } catch { /* ignore */ }
})

async function montar(id: number | null, onSujo = vi.fn()) {
  const r = render(<AvisoProvider><Orcamento_ id={id} onSujo={onSujo} /></AvisoProvider>)
  await screen.findByLabelText('Nome')
  return { onSujo, unmount: r.unmount }
}
const txt = (id: string): string => screen.getByTestId(id).textContent ?? ''
const campo = (r: string): HTMLInputElement => screen.getByLabelText(r) as HTMLInputElement
const botao = (nome: string | RegExp): HTMLButtonElement => screen.getByRole('button', { name: nome }) as HTMLButtonElement
const linhasItens = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>('.itens tbody tr'))

async function adicionarPeloModal(busca: string, qtd: string): Promise<void> {
  const b = (await screen.findByLabelText('Buscar produto')) as HTMLInputElement
  fireEvent.change(b, { target: { value: busca } })
  await waitFor(() => expect(document.querySelectorAll('.adc-lista tbody tr').length).toBe(1))
  fireEvent.keyDown(b, { key: 'Enter' })
  const q = (await screen.findByLabelText('Quantidade')) as HTMLInputElement
  fireEvent.change(q, { target: { value: qtd } })
  await waitFor(() => expect(botao(/Adicionar ao orçamento/).disabled).toBe(false))
  fireEvent.click(botao(/Adicionar ao orçamento/))
}

describe('tela de orçamento', () => {
  test('montar orçamento das camisetas: total R$ 2.485,00, entrada 70% R$ 1.739,50, restante R$ 745,50', async () => {
    instalarApi()
    await montar(null)
    expect(screen.getByText('Número na hora de salvar')).toBeTruthy()
    fireEvent.click(botao(/Adicionar produto/))
    await adicionarPeloModal('manga curta', '38')
    await waitFor(() => expect(linhasItens().length).toBe(1))
    await adicionarPeloModal('manga longa', '9')
    await waitFor(() => expect(linhasItens().length).toBe(2))
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(txt('total')).toMatch(/R\$\s2\.485,00/)
    expect(txt('entrada-valor')).toMatch(/R\$\s1\.739,50/)
    expect(txt('restante-valor')).toMatch(/R\$\s745,50/)
    expect(campo('Entrada (%)').value).toBe('70')
  })

  test('um adesivo de R$ 20 → total R$ 50,00 com aviso; desligar a chave → R$ 20,00', async () => {
    instalarApi([salvo([avulso('Adesivo pequeno', 2000)])])
    await montar(1)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s50,00/))
    expect(screen.getByTestId('aviso-minimo')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Aplicar valor mínimo'))
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s20,00/))
    expect(screen.queryByTestId('aviso-minimo')).toBeNull()
    // a chave continua disponível para ligar de novo
    fireEvent.click(screen.getByLabelText('Aplicar valor mínimo'))
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s50,00/))
  })

  test('cabeçalho: aprovado vira Ordem de Serviço com o mesmo número', async () => {
    instalarApi([salvo([avulso('Serviço', 5500)], { status: 'producao' })])
    await montar(1)
    expect(await screen.findByRole('heading', { name: 'Ordem de Serviço' })).toBeTruthy()
    expect(screen.getByText('Nº 981')).toBeTruthy()
  })

  test('desconto 10% aplica antes do mínimo', async () => {
    instalarApi([salvo([avulso('Serviço', 5500)])])
    await montar(1)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s55,00/))
    fireEvent.click(within(screen.getByRole('group', { name: 'Tipo de desconto' })).getByRole('button', { name: '%' }))
    fireEvent.change(campo('Desconto'), { target: { value: '10' } })
    // 55,00 - 10% = 49,50, abaixo do mínimo de 50,00 → 50,00 (se o mínimo viesse antes, seria 49,50)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s50,00/))
    expect(screen.getByTestId('aviso-minimo')).toBeTruthy()
  })

  test('forma de pagamento por chip: PIX marcado vai no salvar', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    const pix = within(screen.getByRole('group', { name: 'Forma de pagamento' })).getByRole('button', { name: 'PIX' })
    expect(pix.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(pix)
    expect(pix.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect((salvar.mock.calls[0][0] as Orcamento).pagamento).toEqual(['PIX'])
  })

  test('anel de lucro: % do preço e, ao clicar, o detalhamento (aria-expanded)', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    const caixa = screen.getByTestId('lucro').closest('.orc-lucro') as HTMLElement
    expect(caixa.textContent).toMatch(/\d+% do preço/)
    const anel = within(caixa).getByRole('button', { name: /Lucro estimado/ })
    expect(anel.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(anel)
    expect(anel.getAttribute('aria-expanded')).toBe('true')
    expect(caixa.classList.contains('aberto')).toBe(true)
    for (const r of ['Material', 'Instalação e arte', 'Desconto dado', 'Lucro']) expect(within(caixa).getByText(r)).toBeTruthy()
    expect(within(caixa).queryByText('Terceirizado')).toBeNull()
  })

  test('anel de lucro: terceirizado aparece à parte e sai do material', async () => {
    const t = { fornecedorId: 3, fornecedorNome: 'Gráfica Parceira', custo: 4000 }
    const entrada = { ...vazio, descricaoLivre: 'Cartão de visita', precoManual: 10000, terceirizado: t }
    const it = itemDoCalculo(entrada, calcularItem(entrada, cad), null)
    instalarApi([salvo([it])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    const caixa = screen.getByTestId('lucro').closest('.orc-lucro') as HTMLElement
    const valor = (r: string): string => (within(caixa).getByText(r).nextElementSibling?.textContent ?? '').replace(/ /g, ' ')
    expect(valor('Terceirizado')).toBe('R$ 40,00')
    expect(valor('Material')).toBe('R$ 0,00')
  })

  test('lucro abaixo de 30% do preço fica vermelho com a frase', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    const caixa = screen.getByTestId('lucro').closest('.orc-lucro') as HTMLElement
    expect(caixa.classList.contains('baixo')).toBe(false)
    fireEvent.change(campo('Desconto'), { target: { value: '240' } })
    await waitFor(() => expect(txt('lucro')).toMatch(/-/))
    expect(caixa.classList.contains('baixo')).toBe(true)
    expect(caixa.textContent).toContain('Lucro baixo: menos de 30% do preço. Confira o desconto.')
  })

  test('Salvar mostra as etapas, o verde "Salvo R$ …" e volta; erro volta direto', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    const b = botao('Salvar')
    const vis = (): string => b.querySelector('.rotulo .etapa.vis')?.textContent ?? ''
    fireEvent.click(b)
    expect(vis()).toBe('Conferindo os itens')
    expect(b.getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(vis()).toBe('Calculando o total'))
    await waitFor(() => expect(vis()).toBe('Gravando no banco'))
    await waitFor(() => expect(vis().replace(/ /g, ' ')).toBe(' Salvo R$ 250,00'), { timeout: 2000 })
    expect(b.getAttribute('aria-busy')).toBeNull()
    await waitFor(() => expect(vis()).toMatch(/Salvar/), { timeout: 3000 })
    expect(salvar).toHaveBeenCalledTimes(1)

    salvar.mockImplementationOnce(async () => ({ ok: false, erro: 'falhou' }))
    fireEvent.click(b)
    await screen.findByRole('alert')
    await waitFor(() => expect(vis()).toMatch(/Salvar/))
    expect(b.classList.contains('feito')).toBe(false)
  })

  test('PDF e status salvam sem as etapas do Salvar', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
    fireEvent.click(botao(/^PDF do cliente/))
    await screen.findByText('PDF salvo', { selector: '.titulo' })
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(botao('Salvar').classList.contains('ocupado')).toBe(false)
  })

  test('aguardando que vence em até 2 dias: aviso de atenção com "Chamar" (o WhatsApp da tela)', async () => {
    const data = new Date(); data.setDate(data.getDate() - 6)
    const iso = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
    instalarApi([salvo([cavalete()], { data: iso, validadeDias: 7, cliente: { ...cli, nome: 'Erika', telefone: '(67) 99812-4410' } })])
    await montar(1)
    const aviso = await screen.findByRole('status')
    expect(aviso.classList.contains('atencao')).toBe(true)
    expect(aviso.textContent).toContain('Orçamento vence em 1 dia')
    fireEvent.click(within(aviso).getByRole('button', { name: 'Chamar' }))
    await waitFor(() => expect(zap).toHaveBeenCalledTimes(1))
  })

  test('aguardando com validade longe: sem aviso de vencimento', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    expect(screen.queryByRole('status')).toBeNull()
  })

  test('ocultar unitário mostra ••••• na linha', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    expect(linhasItens()[0].textContent).toContain('250,00')
    fireEvent.click(botao('Ocultar valor unitário'))
    const l = linhasItens()[0]
    expect(l.textContent).toContain('•••••')
    expect(within(l).getByTestId('item-total').textContent).toBe('250,00')
    expect(l.querySelector('.n.oculto')?.textContent).toBe('•••••')
  })

  test('Salvar chama salvarOrcamento e mostra o nº 981', async () => {
    instalarApi()
    const { onSujo } = await montar(null)
    expect(onSujo).toHaveBeenLastCalledWith(false)
    fireEvent.change(campo('Nome'), { target: { value: 'Erika Vilhalva' } })
    await waitFor(() => expect(onSujo).toHaveBeenLastCalledWith(true))
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect((salvar.mock.calls[0][0] as Orcamento).cliente.nome).toBe('Erika Vilhalva')
    expect(await screen.findByText('Nº 981')).toBeTruthy()
    await waitFor(() => expect(onSujo).toHaveBeenLastCalledWith(false))
  })

  test('avisa o main sobre alterações: true ao editar, false ao salvar e ao fechar a tela; status é só leitura', async () => {
    instalarApi()
    const { unmount } = await montar(null)
    expect(screen.queryByLabelText('Status')).toBeNull()
    fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
    await waitFor(() => expect(definirAlteracoes).toHaveBeenLastCalledWith(true))
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(definirAlteracoes).toHaveBeenLastCalledWith(false))
    fireEvent.change(campo('Nome'), { target: { value: 'Erika V' } })
    await waitFor(() => expect(definirAlteracoes).toHaveBeenLastCalledWith(true))
    unmount()
    expect(definirAlteracoes).toHaveBeenLastCalledWith(false)
  })

  test('conflito de versão mostra a mensagem do banco e não perde a edição', async () => {
    instalarApi([salvo([cavalete()])])
    const msg = 'Este orçamento foi alterado em outro computador. Reabra para ver a versão atual.'
    await montar(1)
    salvar.mockImplementationOnce(async () => ({ ok: false, erro: msg }))
    fireEvent.change(campo('Nome'), { target: { value: 'Maria Souza' } })
    fireEvent.click(botao(/Salvar/))
    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain(msg)
    expect(campo('Nome').value).toBe('Maria Souza')
    expect(linhasItens().length).toBe(1)
  })

  test('PDF sem itens avisa e não chama salvarPdfCliente', async () => {
    instalarApi()
    await montar(null)
    fireEvent.click(botao(/^PDF do cliente/))
    expect((await screen.findByRole('status')).textContent).toContain('Adicione pelo menos um item')
    expect(pdf).not.toHaveBeenCalled()
    expect(salvar).not.toHaveBeenCalled()
  })

  test('PDF com alterações salva antes e oferece Abrir PDF', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
    fireEvent.click(botao(/^PDF do cliente/))
    const st = await screen.findByText('PDF salvo')
    expect(st).toBeTruthy()
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(pdf).toHaveBeenCalledWith(1)
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(pdf.mock.invocationCallOrder[0])
    fireEvent.click(botao('Abrir PDF'))
    expect(abrirArquivo).toHaveBeenCalledWith('C:\\pdf\\Orcamento-981.pdf')
  })

  test('PDF interno: não aparece em orçamento novo; com alterações salva antes e não registra envio', async () => {
    instalarApi()
    await montar(null)
    expect(screen.queryByRole('button', { name: /^PDF interno/ })).toBeNull()
    cleanup()
    instalarApi([salvo([cavalete()])])
    await montar(1)
    fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
    fireEvent.click(botao(/^PDF interno/))
    expect(await screen.findByText('PDF interno salvo e aberto')).toBeTruthy()
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(pdfInterno).toHaveBeenCalledWith(1)
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(pdfInterno.mock.invocationCallOrder[0])
    expect((window.api.registrarEnvio as unknown as { mock: { calls: unknown[] } }).mock.calls).toHaveLength(0)
  })

  test('Ficha de camisetas: só aparece com item de camiseta; mostra peças e modelos e abre a ficha', async () => {
    instalarApi()
    await montar(null)
    expect(screen.queryByRole('button', { name: /Ficha de camisetas/ })).toBeNull()
    cleanup()
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await screen.findByText('Nº 981')
    expect(screen.queryByRole('button', { name: /Ficha de camisetas/ })).toBeNull()
    cleanup()
    instalarApi([salvo([cavalete(), avulso('Camiseta dry fit gola polo', 3000)])])
    const linha = { nome: 'Ana', modelo: '', tam: 'P', manga: 'Curta', qtd: 2, obs: '' }
    const modelo = { layout: [null, null, null, null], linhas: [linha] }
    const api = window.api as unknown as Record<string, unknown>
    api.lerFicha = vi.fn(async () => ({ ok: true, valor: { modelos: [modelo, { ...modelo, linhas: [{ ...linha, qtd: null }] }] } }))
    const abrirFicha = vi.fn(async () => ({ ok: true, valor: undefined }))
    ;(window.sistema as unknown as Record<string, unknown>).abrirFicha = abrirFicha
    await montar(1)
    expect(await screen.findByText('Ficha: 3 peças (2 modelos)')).toBeTruthy()
    fireEvent.click(botao(/Ficha de camisetas/))
    await waitFor(() => expect(abrirFicha).toHaveBeenCalledWith(1))
    expect(salvar).not.toHaveBeenCalled()
  })

  test('WhatsApp sem DDD avisa; com telefone chama abrirWhatsapp com wa.me', async () => {
    instalarApi([salvo([cavalete()], { cliente: { ...cli, nome: 'Erika Vilhalva' } })])
    await montar(1)
    fireEvent.change(campo('WhatsApp'), { target: { value: '998124410' } })
    fireEvent.click(botao('WhatsApp'))
    expect(await screen.findByText('Informe o WhatsApp do cliente com DDD')).toBeTruthy()
    expect(zap).not.toHaveBeenCalled()
    fireEvent.change(campo('WhatsApp'), { target: { value: '(67) 99812-4410' } })
    fireEvent.click(botao('WhatsApp'))
    await waitFor(() => expect(zap).toHaveBeenCalledTimes(1))
    const url = zap.mock.calls[0][0] as string
    expect(url.startsWith('https://wa.me/5567998124410?text=')).toBe(true)
    const texto = decodeURIComponent(url.split('?text=')[1])
    expect(texto).toContain('Erika')
    expect(texto).toContain('981')
    expect(texto).toMatch(/R\$\s250,00/)
  })

  test('WhatsApp com alterações não salvas salva antes e usa o total salvo', async () => {
    instalarApi([salvo([cavalete()], { cliente: { ...cli, nome: 'Erika Vilhalva', telefone: '(67) 99812-4410' } })])
    await montar(1)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s250,00/))
    fireEvent.click(botao('Editar item'))
    const q = (await screen.findByLabelText('Quantidade')) as HTMLInputElement
    await waitFor(() => expect(q.value).toBe('1'))
    fireEvent.change(q, { target: { value: '2' } })
    await waitFor(() => expect(botao(/Salvar alterações/).disabled).toBe(false))
    fireEvent.click(botao(/Salvar alterações/))
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s500,00/))
    fireEvent.click(botao('WhatsApp'))
    await waitFor(() => expect(zap).toHaveBeenCalledTimes(1))
    expect(salvar).toHaveBeenCalledTimes(1)
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(zap.mock.invocationCallOrder[0])
    const enviado = salvar.mock.calls[0][0] as Orcamento
    expect(resumir(enviado, seed.config).total).toBe(50000)
    expect(decodeURIComponent((zap.mock.calls[0][0] as string).split('?text=')[1])).toMatch(/R\$\s500,00/)
  })

  test('WhatsApp não abre se o salvamento falhar', async () => {
    instalarApi([salvo([cavalete()], { cliente: { ...cli, nome: 'Erika', telefone: '(67) 99812-4410' } })])
    await montar(1)
    fireEvent.change(campo('Nome'), { target: { value: 'Erika V' } })
    salvar.mockImplementation(async () => ({ ok: false, erro: 'falhou' }))
    fireEvent.click(botao('WhatsApp'))
    await waitFor(() => expect(salvar).toHaveBeenCalled())
    expect(zap).not.toHaveBeenCalled()
  })

  test('WhatsApp sem itens recusa como o PDF', async () => {
    instalarApi()
    await montar(null)
    fireEvent.change(campo('WhatsApp'), { target: { value: '(67) 99812-4410' } })
    fireEvent.click(botao('WhatsApp'))
    expect((await screen.findByRole('status')).textContent).toContain('Adicione pelo menos um item')
    expect(zap).not.toHaveBeenCalled()
    expect(salvar).not.toHaveBeenCalled()
  })

  test('item sem preço: PDF e WhatsApp recusam', async () => {
    const ruim: ItemOrcamento = { ...cavalete(), calculado: { ...cavalete().calculado, total: null } }
    instalarApi([salvo([ruim], { cliente: { ...cli, nome: 'Erika', telefone: '(67) 99812-4410' } })])
    await montar(1)
    fireEvent.click(botao(/^PDF do cliente/))
    expect((await screen.findByRole('status')).textContent).toContain('Há itens sem preço — revise antes de enviar')
    expect(pdf).not.toHaveBeenCalled()
    fireEvent.click(botao('WhatsApp'))
    await waitFor(() => expect(screen.getAllByText('Há itens sem preço — revise antes de enviar').length).toBeGreaterThan(0))
    expect(zap).not.toHaveBeenCalled()
    expect(salvar).not.toHaveBeenCalled()
  })

  test('orçamento novo congela o valor mínimo da config ao salvar', async () => {
    instalarApi()
    await montar(null)
    fireEvent.change(campo('Nome'), { target: { value: 'Erika' } })
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect((salvar.mock.calls[0][0] as Orcamento).valorMinimo).toBe(seed.config.valorMinimo)
  })

  test('recalcular: item que ficou sem preço é listado e não é aplicado', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s250,00/))
    ;(window.api as unknown as { listarProdutos: unknown }).listarProdutos = vi.fn(async () => ({ ok: true, valor: [] }))
    fireEvent.click(botao('Recalcular com custos atuais'))
    const dlg = await screen.findByRole('dialog', { name: /Recalcular/ })
    expect(dlg.textContent).toContain('não foi possível recalcular')
    fireEvent.click(within(dlg).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(txt('total')).toMatch(/R\$\s250,00/)
    expect(linhasItens().length).toBe(1)
  })

  test('aplicar o recálculo atualiza o valor mínimo congelado', async () => {
    instalarApi([salvo([cavalete()], { valorMinimo: 1 })])
    await montar(1)
    materiais = (JSON.parse(JSON.stringify(seed.materiais)) as { nome: string; custoCompra: number }[]).map((m) => (m.nome === 'Lona brilho' ? { ...m, custoCompra: 3500 } : m))
    ;(window.api as unknown as { lerConfig: unknown }).lerConfig = vi.fn(async () => ({ ok: true, valor: { ...seed.config, valorMinimo: 7777 } }))
    fireEvent.click(botao('Recalcular com custos atuais'))
    const dlg = await screen.findByRole('dialog', { name: /Recalcular/ })
    fireEvent.click(within(dlg).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect((salvar.mock.calls[0][0] as Orcamento).valorMinimo).toBe(7777)
  })

  test('F2 abre a janela de adicionar; Ctrl+S salva', async () => {
    instalarApi()
    await montar(null)
    fireEvent.keyDown(window, { key: 'F2' })
    expect(await screen.findByRole('dialog', { name: 'Adicione um produto ao orçamento' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
  })

  test('Ctrl+P gera o PDF do cliente e Ctrl+Shift+P o interno (sem imprimir); com janela aberta, nada', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    expect(botao(/^PDF do cliente/).textContent).toContain('Ctrl+P')
    expect(botao(/^PDF interno/).textContent).toContain('Ctrl+Shift+P')
    expect(fireEvent.keyDown(window, { key: 'p', ctrlKey: true })).toBe(false)
    await waitFor(() => expect(pdf).toHaveBeenCalledWith(1))
    expect(fireEvent.keyDown(window, { key: 'P', ctrlKey: true, shiftKey: true })).toBe(false)
    await waitFor(() => expect(pdfInterno).toHaveBeenCalledWith(1))
    fireEvent.keyDown(window, { key: 'F2' })
    await screen.findByRole('dialog', { name: 'Adicione um produto ao orçamento' })
    fireEvent.keyDown(window, { key: 'p', ctrlKey: true })
    expect(pdf).toHaveBeenCalledTimes(1)
  })

  test('Ctrl+Shift+P em orçamento novo (sem PDF interno) não gera nada', async () => {
    instalarApi()
    await montar(null)
    fireEvent.keyDown(window, { key: 'P', ctrlKey: true, shiftKey: true })
    await new Promise((r) => setTimeout(r, 20))
    expect(pdfInterno).not.toHaveBeenCalled()
    expect(salvar).not.toHaveBeenCalled()
  })

  test('recalcular mostra a diferença do cavalete e Aplicar troca o total', async () => {
    instalarApi([salvo([cavalete()])])
    await montar(1)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s250,00/))
    // sem mudança de custo
    fireEvent.click(botao('Recalcular com custos atuais'))
    expect((await screen.findByRole('status')).textContent).toContain('Nenhum preço mudou')
    // custo da lona sobe
    materiais = (JSON.parse(JSON.stringify(seed.materiais)) as { nome: string; custoCompra: number }[]).map((m) => (m.nome === 'Lona brilho' ? { ...m, custoCompra: 3500 } : m))
    const novo = seedParaCadastro({ ...seed, materiais: materiais as SeedJson['materiais'] })
    const depois = calcularItem(cavalete().entrada, novo).total as number
    expect(depois).toBeGreaterThan(25000)
    fireEvent.click(botao('Recalcular com custos atuais'))
    const dlg = await screen.findByRole('dialog', { name: /Recalcular/ })
    expect(dlg.textContent).toContain('Cavalete')
    expect(dlg.textContent).toMatch(/R\$\s250,00/)
    const reais = (c: number): string => `R$ ${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
    expect(dlg.textContent?.replace(/\u00a0/g, ' ')).toContain(reais(depois))
    fireEvent.click(within(dlg).getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(txt('total').replace(/\u00a0/g, ' ')).toBe(reais(depois)))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('editar um item pela janela o substitui (mesma chave, mesma quantidade de linhas)', async () => {
    const original = cavalete()
    instalarApi([salvo([original])])
    await montar(1)
    await waitFor(() => expect(linhasItens().length).toBe(1))
    fireEvent.click(botao('Editar item'))
    const q = (await screen.findByLabelText('Quantidade')) as HTMLInputElement
    await waitFor(() => expect(q.value).toBe('1'))
    fireEvent.change(q, { target: { value: '2' } })
    await waitFor(() => expect(botao(/Salvar alterações/).disabled).toBe(false))
    fireEvent.click(botao(/Salvar alterações/))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(linhasItens().length).toBe(1)
    await waitFor(() => expect(txt('total')).toMatch(/R\$\s500,00/))
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    const enviado = salvar.mock.calls[0][0] as Orcamento
    expect(enviado.itens).toHaveLength(1)
    expect(enviado.itens[0].chave).toBe(original.chave)
    expect(enviado.itens[0].entrada.quantidade).toBe(2)
    // fechou: F2 abre de novo uma janela nova, sem modo de edição
    fireEvent.keyDown(window, { key: 'F2' })
    await screen.findByLabelText('Buscar produto')
    expect(screen.queryByRole('button', { name: /Salvar alterações/ })).toBeNull()
  })

  test('nome do cliente: campo que cresce (textarea) e sem quebra de linha', async () => {
    instalarApi([], [])
    await montar(null)
    const nome = campo('Nome')
    expect(nome.tagName).toBe('TEXTAREA')
    fireEvent.change(nome, { target: { value: 'Associação dos Moradores\ndo Jardim Paulista' } })
    expect(campo('Nome').value).toBe('Associação dos Moradores do Jardim Paulista')
    const enter = fireEvent.keyDown(nome, { key: 'Enter' })
    expect(enter).toBe(false)   // preventDefault: Enter não cria linha nova
  })

  test('cliente: sugestões ao digitar, escolher preenche tudo e mudar o nome vira cliente novo', async () => {
    const erika: Cliente = { id: 7, nome: 'Erika Vilhalva', documento: '123', telefone: '(67) 99812-4410', rua: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Campo Grande' }
    instalarApi([], [erika])
    await montar(null)
    fireEvent.change(campo('Nome'), { target: { value: 'eri' } })
    const op = await screen.findByRole('option', { name: /Erika Vilhalva/ })
    fireEvent.mouseDown(op)
    expect(campo('Nome').value).toBe('Erika Vilhalva')
    expect(campo('WhatsApp').value).toBe('(67) 99812-4410')
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect((salvar.mock.calls[0][0] as Orcamento).cliente).toMatchObject({ id: 7, rua: 'Rua A' })
    fireEvent.change(campo('Nome'), { target: { value: 'Erika Vilhalva Souza' } })
    fireEvent.click(botao(/Salvar/))
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(2))
    expect((salvar.mock.calls[1][0] as Orcamento).cliente.id).toBeNull()
  })
})

describe('lista de orçamentos', () => {
  const lista: ItemListaOrcamento[] = [
    { id: 3, os: 983, data: '2026-10-27', clienteId: null, telefone: '', resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30, clienteNome: 'Erika Vilhalva', atendente: 'Josevaldo', status: 'aguardando', total: 58000 },
    { id: 2, os: 982, data: '2026-10-26', clienteId: null, telefone: '', resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30, clienteNome: 'Grupo Gaúcho', atendente: 'Maria', status: 'producao', total: 248500 },
    { id: 1, os: 981, data: '2026-10-20', clienteId: null, telefone: '', resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 36500, clienteNome: 'Mercado Sol', atendente: 'Josevaldo', status: 'entregue', total: 5000 },
  ]
  function instalarLista(): { duplicar: ReturnType<typeof vi.fn> } {
    const duplicar = vi.fn(async () => ({ ok: true, valor: 9 }))
    ;(window as unknown as { api: unknown }).api = { listarOrcamentos: vi.fn(async () => ({ ok: true, valor: lista })), duplicarOrcamento: duplicar, lerOrcamento: vi.fn(async () => ({ ok: true, valor: { itens: [] } })) }
    return { duplicar }
  }

  test('mostra colunas em pt-BR, busca por cliente e por OS, abre com duplo clique e duplica', async () => {
    const { duplicar } = instalarLista()
    const onAbrir = vi.fn()
    const onNovo = vi.fn()
    render(<AvisoProvider><Orcamentos onNovo={onNovo} onAbrir={onAbrir} /></AvisoProvider>)
    await within(screen.getByRole('table', { name: 'Orçamentos' })).findByText('Erika Vilhalva')
    const linhas = (): string[] => Array.from(document.querySelectorAll('tbody tr')).map((tr) => tr.textContent ?? '')
    expect(linhas()[0].replace(/\u00a0/g, ' ')).toContain('27/10')
    expect(linhas()[0].replace(/\u00a0/g, ' ')).toContain('R$ 580,00')
    expect(linhas()[0]).toContain('Aguardando')
    expect(linhas()[1]).toContain('Em produção')
    expect(linhas()[2]).toContain('Entregue')
    fireEvent.change(screen.getByLabelText('Buscar orçamento'), { target: { value: 'gauch' } })
    expect(linhas()).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Buscar orçamento'), { target: { value: '981' } })
    expect(linhas()).toHaveLength(1)
    expect(linhas()[0]).toContain('Mercado Sol')
    fireEvent.doubleClick(document.querySelector('tbody tr') as HTMLElement)
    expect(onAbrir).toHaveBeenCalledWith(1)
    fireEvent.click(botao('Duplicar'))
    await waitFor(() => expect(duplicar).toHaveBeenCalledWith(1))
    await waitFor(() => expect(onAbrir).toHaveBeenLastCalledWith(9))
    fireEvent.click(botao(/Novo orçamento/))
    expect(onNovo).toHaveBeenCalled()
  })

  test('Enter abre o selecionado e setas mudam a seleção', async () => {
    instalarLista()
    const onAbrir = vi.fn()
    render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={onAbrir} /></AvisoProvider>)
    await within(screen.getByRole('table', { name: 'Orçamentos' })).findByText('Erika Vilhalva')
    const busca = screen.getByLabelText('Buscar orçamento')
    fireEvent.keyDown(busca, { key: 'ArrowDown' })
    fireEvent.keyDown(busca, { key: 'Enter' })
    expect(onAbrir).toHaveBeenCalledWith(2)
  })
})

describe('busca por OS com três dígitos', () => {
  test('1, 01 e 001 acham a OS 1 (mostrada como 001)', async () => {
    const mk = (id: number, os: number, nome: string): ItemListaOrcamento => ({ id, os, data: '2026-10-27', clienteId: null, telefone: '', resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 30, clienteNome: nome, atendente: 'Josevaldo', status: 'aguardando', total: 1000 })
    const lista = [mk(2, 12, 'Bruno'), mk(1, 1, 'Ana')]
    ;(window as unknown as { api: unknown }).api = { listarOrcamentos: vi.fn(async () => ({ ok: true, valor: lista })), lerOrcamento: vi.fn(async () => ({ ok: true, valor: { itens: [] } })) }
    render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={vi.fn()} /></AvisoProvider>)
    await screen.findByText('Ana')
    const linhas = (): string[] => Array.from(document.querySelectorAll('tbody tr')).map((tr) => tr.textContent ?? '')
    expect(linhas()[1]).toContain('001')
    expect(linhas()[0]).toContain('012')
    for (const q of ['01', '001']) {
      fireEvent.change(screen.getByLabelText('Buscar orçamento'), { target: { value: q } })
      expect(linhas().filter((t) => t.includes('Ana'))).toHaveLength(1)
    }
    fireEvent.change(screen.getByLabelText('Buscar orçamento'), { target: { value: '001' } })
    expect(linhas()).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Buscar orçamento'), { target: { value: '12' } })
    expect(linhas()).toHaveLength(1)
    expect(linhas()[0]).toContain('Bruno')
    // "0" não acha toda OS abaixo de 100 por causa do zero da frente
    fireEvent.change(screen.getByLabelText('Buscar orçamento'), { target: { value: '0' } })
    expect(linhas()).toHaveLength(0)
  })
})
