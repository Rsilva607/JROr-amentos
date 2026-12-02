// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { formatarReais } from '../../src/shared/dinheiro'
import { hojeLocal } from '../../src/shared/orcamento'
import { mesesAte, montarCaixa, montarRelatorio, periodoDoMes } from '../../src/shared/relatorios'
import { variacaoPct } from '../../src/shared/visual'
import type { Periodo } from '../../src/shared/relatorios'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import PdfMes from '../../src/renderer/src/pdf/PdfMes'
import PdfRelatorio from '../../src/renderer/src/pdf/PdfRelatorio'
import Relatorios from '../../src/renderer/src/telas/Relatorios'
import { dadosOutubro, seed } from './dados-relatorio'

const texto = (c: HTMLElement | Element): string => (c.textContent ?? '').replace(/\u00a0/g, ' ')
const dados = dadosOutubro()
const rel = montarRelatorio(dados)
const OUT = periodoDoMes(2026, 10)
const fmt = (c: number): string => formatarReais(c).replace('R$ ', '')

let dadosRelatorio = vi.fn()
let dadosCaixa = vi.fn()
let salvarPdfMes = vi.fn()
let salvarPdfRelatorio = vi.fn()
let salvarCsv = vi.fn()
function instalar(falha = false): void {
  // sempre devolve os dados de outubro: os testes não dependem do dia em que rodam
  dadosRelatorio = vi.fn(async () => (falha ? { ok: false, erro: 'Banco ocupado' } : { ok: true, valor: dados }))
  salvarPdfMes = vi.fn(async () => ({ ok: true, valor: 'C:\\x.pdf' }))
  dadosCaixa = vi.fn(async () => (falha ? { ok: false, erro: 'Banco ocupado' } : { ok: true, valor: { periodo: dados.periodo, pedidos: dados.aprovados, config: dados.config } }))
  salvarPdfRelatorio = vi.fn(async () => ({ ok: true, valor: 'C:\\y.pdf' }))
  salvarCsv = vi.fn(async () => ({ ok: true, valor: 'C:\\z.csv' }))
  ;(window as unknown as { api: unknown }).api = {
    dadosRelatorio, dadosCaixa, listarCategorias: vi.fn(async () => ({ ok: true, valor: [] })), lerEmpresa: vi.fn(async () => ({ ok: true, valor: seed.empresa })), lerLogo: vi.fn(async () => ({ ok: true, valor: null })),
  }
  ;(window as unknown as { sistema: unknown }).sistema = { salvarPdfMes, salvarPdfRelatorio, salvarCsv }
}
Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true })
beforeEach(() => { instalar() })
afterEach(() => {
  cleanup()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
  try { localStorage.clear() } catch { /* sem armazenamento */ }
})

function mesAtual(): Periodo {
  const [a, m] = hojeLocal().split('-').map(Number)
  return periodoDoMes(a, m)
}
async function montar(onAbrir = vi.fn()) {
  render(<AvisoProvider><Relatorios onAbrir={onAbrir} /></AvisoProvider>)
  await screen.findByText('Pedidos aprovados no período')
  return { onAbrir }
}
const tabelaPedidos = (): HTMLElement => screen.getByRole('table', { name: 'Pedidos aprovados no período' })
const quadro = (nome: string): HTMLElement => screen.getByRole('region', { name: nome })

describe('Relatórios (tela)', () => {
  test('abre no mês atual e mostra os 4 números calculados pelo montarRelatorio', async () => {
    await montar()
    expect(dadosRelatorio).toHaveBeenCalledWith(mesAtual())
    const kpis = texto(document.querySelector('.kpis') as HTMLElement)
    expect(kpis).toContain(`de ${rel.orcados}`)
    expect(kpis).toContain(`${rel.taxaFechamento}% de fechamento`)
    expect(kpis).toContain(formatarReais(rel.faturamento))
    expect(kpis).toContain(formatarReais(rel.lucro))
    expect(kpis).toContain(formatarReais(rel.material))
    expect(kpis).toContain(`+ ${formatarReais(rel.instalacaoArte)} instalação e arte`)
    expect(texto(document.querySelectorAll('.cartao-num')[2])).toContain(`Pedidos aprovados${rel.aprovados} de ${rel.orcados}`)
  })

  test('aba Caixa: lê o caixa do período e mostra recebido, dinheiro que entrou, bolinhas e o que fica para depois', async () => {
    await montar()
    expect(dadosCaixa).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('tab', { name: 'Caixa' }))
    expect(screen.getByRole('tab', { name: 'Caixa' }).getAttribute('aria-selected')).toBe('true')
    await screen.findByRole('table', { name: 'Dinheiro que entrou' })
    expect(dadosCaixa).toHaveBeenCalledWith(mesAtual())
    const c = montarCaixa({ periodo: dados.periodo, pedidos: dados.aprovados, config: dados.config })
    const kpis = texto(document.querySelector('.kpis') as HTMLElement)
    for (const v of [c.recebido, c.entradas.valor, c.restantes.valor, c.aReceberTotal]) expect(kpis).toContain(formatarReais(v))
    const entrou = screen.getByRole('table', { name: 'Dinheiro que entrou' })
    expect(within(entrou).getAllByRole('row')).toHaveLength(c.movimentos.length + 2)
    expect(texto(entrou)).toContain('Entrada 50%')
    expect(texto(entrou)).toContain(`Total recebido${formatarReais(c.recebido)}`)
    const falta = screen.getByRole('table', { name: 'Fica para o mês que vem' })
    expect(texto(falta)).toContain(`Total a receber${formatarReais(c.aReceberTotal)}`)
    // uma bolinha por pedido que esperava o restante: 1 recebido (cheia) e 2 esperando
    expect(document.querySelectorAll('.rel-bolinhas i')).toHaveLength(3)
    expect(document.querySelectorAll('.rel-bolinhas i.cheia')).toHaveLength(1)
    // a barra do dia com foco mostra o valor do dia
    fireEvent.focus(screen.getByRole('img', { name: `10/10: ${formatarReais(110000)}` }))
    expect(texto(document.querySelector('.rel-dias-valor') as HTMLElement)).toBe(`10/10 ${formatarReais(110000)}`)
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Caixa' }), { key: 'ArrowLeft' })
    expect(await screen.findByText('Pedidos aprovados no período')).toBeTruthy()
  })

  test('mostra os quadros: fornecedor com total, serviços, clientes e atendentes', async () => {
    await montar()
    const forn = quadro('Gasto com material por fornecedor')
    for (const f of rel.porFornecedor) expect(texto(forn)).toContain(f.nome)
    expect(texto(forn)).toContain(`total ${formatarReais(rel.material)}`)
    const serv = texto(quadro('Serviços mais vendidos'))
    for (const s of rel.servicos) expect(serv).toContain(s.categoria)
    const cli = texto(quadro('Clientes que mais compram'))
    expect(cli).toContain('Erika Vilhalva')
    expect(cli).toContain('Bruno Mendes')
    const at = texto(quadro('Por atendente'))
    expect(at).toContain('Josevaldo')
    expect(at).toContain('Rafael')
  })

  test('trocar o período chama dadosRelatorio com o novo Periodo; personalizado usa de e até', async () => {
    await montar()
    dadosRelatorio.mockClear()
    const seletor = screen.getByLabelText('Período') as HTMLSelectElement
    const anterior = seletor.options[1].value
    fireEvent.change(seletor, { target: { value: anterior } })
    await waitFor(() => expect(dadosRelatorio).toHaveBeenCalledTimes(6))
    const [a, m] = anterior.split('-').map(Number)
    // os 6 meses até o escolhido, para o gráfico e a comparação
    expect(dadosRelatorio.mock.calls.map(([p]) => p)).toEqual(mesesAte(periodoDoMes(a, m), 6))
    fireEvent.change(seletor, { target: { value: 'personalizado' } })
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-10-05' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-10-20' } })
    await waitFor(() => expect(dadosRelatorio).toHaveBeenLastCalledWith({ de: '2026-10-05', ate: '2026-10-20' }))
  })

  test('personalizado com início depois do fim não consulta e avisa', async () => {
    await montar()
    fireEvent.change(screen.getByLabelText('Período'), { target: { value: 'personalizado' } })
    await waitFor(() => expect(dadosRelatorio).toHaveBeenCalled())
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-10-05' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-10-20' } })
    await waitFor(() => expect(dadosRelatorio).toHaveBeenLastCalledWith({ de: '2026-10-05', ate: '2026-10-20' }))
    dadosRelatorio.mockClear()
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-10-25' } })
    expect(await screen.findByText(/data inicial/i)).toBeTruthy()
    expect(dadosRelatorio).not.toHaveBeenCalled()
    expect(screen.queryByText('Pedidos aprovados no período')).toBeNull()
  })

  test('lista de pedidos: todos, filtro Em produção e Entregues', async () => {
    await montar()
    const linhas = (): string[] => within(tabelaPedidos()).getAllByRole('row').slice(1).map((r) => r.textContent ?? '')
    expect(linhas()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Em produção' }))
    expect(linhas()).toHaveLength(2)
    expect(linhas().every((l) => l.includes('Em produção'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Entregues' }))
    expect(linhas()).toHaveLength(1)
    expect(linhas()[0]).toContain('Entregue')
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    expect(linhas()).toHaveLength(3)
  })

  test('clicar na linha abre o orçamento', async () => {
    const { onAbrir } = await montar()
    fireEvent.click(within(tabelaPedidos()).getByText('Bruno Mendes'))
    expect(onAbrir).toHaveBeenCalledWith(2)
  })

  test('botões chamam salvarPdfMes, salvarPdfRelatorio e salvarCsv com o período', async () => {
    await montar()
    const p = mesAtual()
    fireEvent.click(screen.getByRole('button', { name: /PDF do mês/ }))
    await waitFor(() => expect(salvarPdfMes).toHaveBeenCalledWith(p))
    await waitFor(() => expect((screen.getByRole('button', { name: /Imprimir relatório/ }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: /Imprimir relatório/ }))
    await waitFor(() => expect(salvarPdfRelatorio).toHaveBeenCalledWith(p))
    await waitFor(() => expect((screen.getByRole('button', { name: /Exportar Excel/ }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }))
    await waitFor(() => expect(salvarCsv).toHaveBeenCalledWith(p))
  })

  test('clique duplo (ou em outro botão) enquanto salva não chama de novo', async () => {
    let solta!: () => void
    salvarPdfMes.mockImplementation(() => new Promise((r) => { solta = () => r({ ok: true, valor: null }) }))
    await montar()
    const b = screen.getByRole('button', { name: /PDF do mês/ })
    fireEvent.click(b)
    fireEvent.click(b)
    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }))
    expect(salvarPdfMes).toHaveBeenCalledTimes(1)
    expect(salvarCsv).not.toHaveBeenCalled()
    solta()
    await waitFor(() => expect((screen.getByRole('button', { name: /Exportar Excel/ }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }))
    expect(salvarCsv).toHaveBeenCalledTimes(1)
  })

  test('falha ao salvar mostra o aviso de erro e libera os botões', async () => {
    salvarCsv.mockResolvedValue({ ok: false, erro: 'Disco cheio' })
    await montar()
    fireEvent.click(screen.getByRole('button', { name: /Exportar Excel/ }))
    expect(await screen.findByText('Disco cheio')).toBeTruthy()
    expect((screen.getByRole('button', { name: /Exportar Excel/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  test('falha de carga mostra o erro e nenhum quadro', async () => {
    instalar(true)
    render(<AvisoProvider><Relatorios onAbrir={vi.fn()} /></AvisoProvider>)
    expect(await screen.findByText(/O relatório de .+ não carregou/)).toBeTruthy()
    expect(screen.queryByText('Pedidos aprovados no período')).toBeNull()
    expect(screen.queryByText('Gasto com material por fornecedor')).toBeNull()
    expect(document.querySelector('.kpis')).toBeNull()
  })

  test('trocar o período depois de uma falha recarrega e mostra os quadros', async () => {
    instalar()
    dadosRelatorio.mockImplementation(async (p: Periodo) => (p.de === mesAtual().de ? { ok: false, erro: 'Banco ocupado' } : { ok: true, valor: dados }))
    render(<AvisoProvider><Relatorios onAbrir={vi.fn()} /></AvisoProvider>)
    await screen.findByText(/não carregou/)
    const seletor = screen.getByLabelText('Período') as HTMLSelectElement
    fireEvent.change(seletor, { target: { value: seletor.options[1].value } })
    expect(await screen.findByText('Pedidos aprovados no período')).toBeTruthy()
    expect(screen.queryByText(/não carregou/)).toBeNull()
  })

  test('compara com o mês anterior: ▲ e a % certa no faturamento', async () => {
    const menor = { ...dados, aprovados: dados.aprovados.slice(0, 1) }
    dadosRelatorio.mockImplementation(async (p: Periodo) => ({ ok: true, valor: p.de === mesAtual().de ? dados : menor }))
    await montar()
    const anterior = montarRelatorio(menor)
    const cartao = texto(document.querySelector('.cartao-num') as HTMLElement)
    expect(cartao).toContain(`vs ${formatarReais(anterior.faturamento)}`)
    expect(cartao).toContain(`▲ ${variacaoPct(rel.faturamento, anterior.faturamento)}%`)
    expect(screen.getByRole('img', { name: /Faturamento e lucro de/ })).toBeTruthy()
  })

  test('mês anterior sem faturamento: variação vira —, nada de NaN ou Infinity', async () => {
    const zerado = { ...dados, aprovados: [], orcados: [] }
    dadosRelatorio.mockImplementation(async (p: Periodo) => ({ ok: true, valor: p.de === mesAtual().de ? dados : zerado }))
    await montar()
    expect(texto(document.querySelector('.cartao-num') as HTMLElement)).toContain('—')
    expect(texto(document.querySelector('.kpis') as HTMLElement)).not.toMatch(/NaN|Infinity/)
  })

  test('lucro negativo: cartão em alerta, lucro real na lista e frase sem "R$ -"', async () => {
    const neg = { ...dados, aprovados: dados.aprovados.map((a) => ({ ...a, orcamento: { ...a.orcamento, desconto: { tipo: 'pct' as const, valor: 90 } } })) }
    const relNeg = montarRelatorio(neg)
    expect(relNeg.lucro).toBeLessThan(0)
    dadosRelatorio.mockImplementation(async () => ({ ok: true, valor: neg }))
    await montar()
    const q = texto(quadro('Para onde foi o dinheiro'))
    expect(q).toContain('Neste período o desconto passou do lucro, que ficou negativo.')
    expect(q).not.toContain('R$ -')
    expect(q).toContain(formatarReais(relNeg.lucro))
    expect(document.querySelectorAll('.cartao-num')[1].querySelector('.valor')?.className).toContain('alerta')
  })

  test('mês atual sem faturamento: "Sem faturamento neste período"', async () => {
    const zerado = { ...dados, aprovados: [], orcados: [] }
    dadosRelatorio.mockImplementation(async () => ({ ok: true, valor: zerado }))
    render(<AvisoProvider><Relatorios onAbrir={vi.fn()} /></AvisoProvider>)
    expect(await screen.findByText('Sem faturamento neste período')).toBeTruthy()
  })

  test('6 meses sem faturamento: "Sem faturamento nos últimos 6 meses"', async () => {
    const zerado = { ...dados, aprovados: [], orcados: [] }
    dadosRelatorio.mockImplementation(async () => ({ ok: true, valor: zerado }))
    render(<AvisoProvider><Relatorios onAbrir={vi.fn()} /></AvisoProvider>)
    expect(await screen.findByText('Sem faturamento nos últimos 6 meses')).toBeTruthy()
  })

  test('personalizado não mostra Últimos 6 meses nem comparação', async () => {
    await montar()
    expect(screen.getByRole('region', { name: 'Últimos 6 meses' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Período'), { target: { value: 'personalizado' } })
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Últimos 6 meses' })).toBeNull())
    expect(texto(document.querySelector('.kpis') as HTMLElement)).not.toContain('vs ')
  })

  test('setas trocam o mês; a seta para frente fica desligada no mês atual', async () => {
    await montar()
    expect((screen.getByRole('button', { name: 'Próximo mês' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
    const seletor = screen.getByLabelText('Período') as HTMLSelectElement
    expect(seletor.value).toBe(seletor.options[1].value)
    expect((screen.getByRole('button', { name: 'Próximo mês' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('PdfMes', () => {
  async function montarMes(onPronto = vi.fn()) {
    const r = render(<PdfMes periodo={OUT} onPronto={onPronto} />)
    await screen.findByText(/Controle do mês · Outubro de 2026/)
    return { ...r, onPronto }
  }

  test('título, selo, 4 totais, linha de total igual à soma e fornecedores', async () => {
    const { container } = await montarMes()
    const t = texto(container)
    expect(t).toContain('USO INTERNO')
    expect(t).toContain('pedidos aprovados de 01/10 a 31/10/2026')
    expect(t).toContain(formatarReais(rel.faturamento))
    const tabela = container.querySelector('table.mes') as HTMLElement
    const linhas = [...tabela.querySelectorAll('tbody tr')]
    expect(linhas).toHaveLength(rel.pedidos.length + 1)
    expect(texto(linhas.at(-1)!)).toContain(`Total · ${rel.pedidos.length} pedidos`)
    const celulas = [...linhas.at(-1)!.querySelectorAll('td.n')].map((c) => texto(c))
    expect(celulas).toEqual([fmt(rel.faturamento), fmt(rel.material), fmt(rel.instalacaoArte), fmt(rel.lucro)])
    expect(rel.pedidos.reduce((s, p) => s + p.total, 0)).toBe(rel.faturamento)
    for (const f of rel.porFornecedor) expect(t).toContain(f.nome)
    expect(t).toContain('Gasto com fornecedor')
  })

  test('depois da página 1 vem a página do caixa, antes das páginas dos pedidos', async () => {
    const { container } = await montarMes()
    const c = montarCaixa({ periodo: dados.periodo, pedidos: dados.aprovados, config: dados.config })
    const pagina = container.querySelector('.mes-caixa') as HTMLElement
    expect(pagina.previousElementSibling?.classList.contains('mes-pedido')).toBe(false)
    expect(pagina.nextElementSibling?.classList.contains('mes-pedido')).toBe(true)
    const t = texto(pagina)
    expect(t).toContain('Caixa do mês · Outubro de 2026')
    expect(t).toContain(`Total recebido${fmt(c.recebido)}`)
    expect(t).toContain(`Total a receber${fmt(c.aReceberTotal)}`)
    expect(pagina.querySelectorAll('tbody tr')).toHaveLength(c.movimentos.length + 1 + c.aReceber.length + 1)
  })

  test('uma seção por pedido, com um DetalheItem por item', async () => {
    const { container } = await montarMes()
    const itens = dados.aprovados.reduce((s, p) => s + p.orcamento.itens.filter((i) => i.calculado.total !== null).length, 0)
    expect(container.querySelectorAll('.det-item')).toHaveLength(itens)
    const secoes = container.querySelectorAll('.mes-pedido')
    expect(secoes).toHaveLength(rel.pedidos.length)
    expect(texto(secoes[0])).toContain('OS 901')
    expect(texto(secoes[0])).toContain('Erika Vilhalva')
  })

  test('rodapé: gerado em dd/mm/aaaa HH:mm por atendente lembrado', async () => {
    localStorage.setItem('jr.atendente', 'Josevaldo')
    const { container } = await montarMes()
    expect(texto(container)).toMatch(/Gerado em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} por Josevaldo/)
  })

  test('sem atendente lembrado o rodapé não inventa nome', async () => {
    const { container } = await montarMes()
    expect(texto(container)).toMatch(/Gerado em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}\./)
    expect(texto(container)).not.toMatch(/Gerado em [^.]* por /)
  })

  test('avisa pronto uma vez, só depois do logo carregar', async () => {
    const { onPronto } = await montarMes()
    await waitFor(() => expect((document.querySelector('.pdf-hd img') as HTMLImageElement | null)).toBeTruthy())
    await new Promise((r) => setTimeout(r, 20))
    expect(onPronto).not.toHaveBeenCalled()
    fireEvent.load(document.querySelector('.pdf-hd img') as HTMLImageElement)
    await waitFor(() => expect(onPronto).toHaveBeenCalledTimes(1))
  })

  test('falha de carga mostra erro e nunca avisa pronto', async () => {
    instalar(true)
    const onPronto = vi.fn()
    render(<PdfMes periodo={OUT} onPronto={onPronto} />)
    expect(await screen.findByRole('alert')).toBeTruthy()
    await new Promise((r) => setTimeout(r, 20))
    expect(onPronto).not.toHaveBeenCalled()
  })
})

describe('PdfRelatorio', () => {
  test('mostra os mesmos números e quadros da tela', async () => {
    const { container } = render(<PdfRelatorio periodo={OUT} onPronto={vi.fn()} />)
    await screen.findByText(/Relatório · Outubro de 2026/)
    const t = texto(container)
    expect(t).toContain(formatarReais(rel.faturamento))
    expect(t).toContain(formatarReais(rel.lucro))
    expect(t).toContain(formatarReais(rel.material))
    for (const f of rel.porFornecedor) expect(t).toContain(f.nome)
    for (const s of rel.servicos) expect(t).toContain(s.categoria)
    expect(t).toContain('Clientes que mais compram')
    expect(t).toContain('Por atendente')
    for (const p of rel.pedidos) expect(t).toContain(p.clienteNome)
  })
})
