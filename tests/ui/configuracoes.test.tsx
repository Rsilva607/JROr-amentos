// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import Configuracoes from '../../src/renderer/src/telas/Configuracoes'
import App from '../../src/renderer/src/App'

const empresa = { nome: 'JR Comunicação Visual', cnpj: '20.471.622/0001-05', whatsapp: '(67) 98137-3490', email: 'a@b.com', endereco: 'R. Luiz Bento, 142', pix: '0006', titularPix: 'Josevaldo' }
const cfgOrc = {
  proximaOs: 12, validadeDias: 30, formasPagamento: ['PIX', 'Cartão'], modeloPrazo: '{dias} dias úteis',
  mensagemWhatsapp: 'Olá {cliente}, OS {os}: {total}', diasParado: 5, mensagemRetorno: 'Oi {cliente}, sobre a OS {os}',
}
const ok = <T,>(valor: T) => ({ ok: true as const, valor })

let api: Record<string, ReturnType<typeof vi.fn>>
let sistema: Record<string, ReturnType<typeof vi.fn>>
function instalar(): void {
  api = {
    lerEmpresa: vi.fn(async () => ok({ ...empresa })), salvarEmpresa: vi.fn(async () => ok(undefined)),
    lerCondicoes: vi.fn(async () => ok(['Condição A', 'Condição B'])), salvarCondicoes: vi.fn(async () => ok(undefined)),
    lerConfig: vi.fn(async () => ok({ valorMinimo: 3000, passoArredondamento: 50 })), salvarConfig: vi.fn(async () => ok(undefined)),
    lerConfigOrcamento: vi.fn(async () => ok({ ...cfgOrc })), salvarConfigOrcamento: vi.fn(async () => ok(undefined)),
    lerLogo: vi.fn(async () => ok(null)), salvarLogo: vi.fn(async () => ok(undefined)),
  }
  sistema = {
    infoBanco: vi.fn(async () => ok({ caminho: '\\\\PC\\JR\\jr-orcamentos.db', pastaBackup: 'D:\\Backups JR', backupAutomatico: false, ultimoBackup: null })),
    escolherBanco: vi.fn(async () => ok(null)), criarBanco: vi.fn(async () => ok(null)), definirBackup: vi.fn(async () => ok(undefined)),
    escolherPastaBackup: vi.fn(async () => ok(null)), fazerBackupAgora: vi.fn(async () => ok('D:\\Backups JR\\jr-orcamentos 2026-10-28 0802.db')),
    abrirPastaBackup: vi.fn(async () => ok(undefined)), restaurarBackup: vi.fn(async () => ok(false)),
    definirAlteracoes: vi.fn(), aoAvisoSistema: vi.fn(() => () => {}),
  }
  ;(window as unknown as { api: unknown }).api = api
  ;(window as unknown as { sistema: unknown }).sistema = sistema
}
/** jsdom não decodifica imagens: simula o `new Image()` que carrega ou falha conforme `imagemValida`. */
let imagemValida = true
class ImagemFalsa {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_: string) { setTimeout(() => (imagemValida ? this.onload : this.onerror)?.(), 0) }
}
vi.stubGlobal('Image', ImagemFalsa)
/** jsdom não tem ResizeObserver: este avisa uma vez, logo ao observar. */
class ObservadorFalso {
  constructor(private cb: () => void) {}
  observe(): void { this.cb() }
  disconnect(): void {}
}
vi.stubGlobal('ResizeObserver', ObservadorFalso)
afterEach(() => {
  imagemValida = true
  cleanup()
  delete (window as unknown as { api?: unknown }).api
  delete (window as unknown as { sistema?: unknown }).sistema
})
async function montar(onSujo?: (s: boolean) => void): Promise<void> {
  render(<AvisoProvider><Configuracoes onSujo={onSujo} /></AvisoProvider>)
  await screen.findByLabelText('Nome')
}
const aba = (n: string): boolean => fireEvent.click(screen.getByRole('button', { name: n }))
const digitar = (rotulo: string, v: string): boolean => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: v } })

describe('Configurações', () => {
  test('Celular: liga com PIN e mostra o endereço; no celular some banco e celular', async () => {
    instalar()
    const info = { ligado: false, temPin: false, enderecos: [] as string[], erro: null }
    const s2 = sistema as Record<string, unknown>
    s2.infoCelular = vi.fn(async () => ok(info))
    s2.definirCelular = vi.fn(async () => ok({ ligado: true, temPin: true, enderecos: ['http://192.168.0.7:8130'], erro: null }))
    await montar()
    aba('Acesso pelo celular')
    fireEvent.change(await screen.findByLabelText('PIN do celular'), { target: { value: '1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar PIN' }))
    expect(await screen.findByText('http://192.168.0.7:8130')).toBeTruthy()
    expect(s2.definirCelular).toHaveBeenCalledWith({ pin: '1234' })
    cleanup()
    s2.celular = true
    await montar()
    expect(screen.queryByRole('button', { name: 'Banco de dados e backup' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Acesso pelo celular' })).toBeNull()
  })

  test('carrega e salva Empresa; condições sem linhas vazias', async () => {
    instalar()
    const sujo = vi.fn()
    await montar(sujo)
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('JR Comunicação Visual')
    expect((screen.getByLabelText('Condição 1') as HTMLInputElement).value).toBe('Condição A')
    expect((screen.getByLabelText('Condição 2') as HTMLInputElement).value).toBe('Condição B')
    digitar('Nome', 'JR Novo')
    expect(screen.getByText('Alterações não salvas')).toBeTruthy()
    digitar('Condição 1', '  Uma ')
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar condição' }))
    const nova = screen.getByLabelText('Condição 3') as HTMLInputElement
    expect(nova.value).toBe('')
    expect(document.activeElement).toBe(nova)
    fireEvent.click(screen.getByRole('button', { name: 'Remover condição 2' }))
    expect(screen.queryByLabelText('Condição 3')).toBeNull()
    await waitFor(() => expect(sujo).toHaveBeenLastCalledWith(true))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    await waitFor(() => expect(api.salvarEmpresa).toHaveBeenCalledWith({ ...empresa, nome: 'JR Novo' }))
    expect(api.salvarCondicoes).toHaveBeenCalledWith(['Uma'])
    await waitFor(() => expect(sujo).toHaveBeenLastCalledWith(false))
    expect(screen.queryByText('Alterações não salvas')).toBeNull()
  })

  test('prévia do PDF: página A4 real, escala igual nos dois eixos, acompanha o formulário', async () => {
    instalar()
    const largura = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
    const pagina = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(750)
    try {
      await montar()
      const previa = screen.getByLabelText('Prévia do PDF do cliente')
      expect(previa.style.aspectRatio).toBe('210 / 297')
      const pag = previa.querySelector('.pdf-pagina') as HTMLElement
      expect(pag.style.transform).toBe('scale(0.4)')
      expect(pag.querySelector('.pdf-emp b')?.textContent).toBe('JR Comunicação Visual')
      digitar('Nome', 'Gráfica Nova')
      expect(pag.querySelector('.pdf-emp b')?.textContent).toBe('Gráfica Nova')
      digitar('Condição 2', 'Frete por conta do cliente')
      expect(pag.querySelector('.pdf-cond')?.textContent).toContain('Frete por conta do cliente')
      expect(pag.textContent).toContain('R$ 5.840,00')
    } finally { largura.mockRestore(); pagina.mockRestore() }
  })

  test('Descartar volta ao gravado', async () => {
    instalar()
    await montar()
    digitar('Nome', 'Outro')
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('JR Comunicação Visual')
    expect(api.salvarEmpresa).not.toHaveBeenCalled()
  })

  test('logo grande demais mostra o erro do repositório', async () => {
    instalar()
    api.salvarLogo.mockResolvedValue({ ok: false, erro: 'A logo é grande demais. Use uma imagem de até 2 MB.' })
    await montar()
    const arquivo = new File([new Uint8Array(10)], 'logo.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Arquivo do logo'), { target: { files: [arquivo] } })
    expect(await screen.findByText('A logo é grande demais. Use uma imagem de até 2 MB.')).toBeTruthy()
    expect(api.salvarLogo.mock.calls[0][0]).toMatch(/^data:image\/png;base64,/)
  })

  test('imagem que não decodifica não é salva e mostra erro', async () => {
    instalar()
    imagemValida = false
    await montar()
    const arquivo = new File([new Uint8Array(10)], 'logo.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Arquivo do logo'), { target: { files: [arquivo] } })
    expect(await screen.findByText('Não foi possível abrir essa imagem. Use um PNG ou JPG válido.')).toBeTruthy()
    expect(api.salvarLogo).not.toHaveBeenCalled()
  })

  test('Usar o logo padrão grava null', async () => {
    instalar()
    api.lerLogo.mockResolvedValue(ok('data:image/png;base64,AAAA'))
    await montar()
    fireEvent.click(screen.getByRole('button', { name: 'Usar o logo padrão' }))
    await waitFor(() => expect(api.salvarLogo).toHaveBeenCalledWith(null))
  })

  test('número da próxima OS menor que o atual é recusado antes de salvar', async () => {
    instalar()
    await montar()
    aba('Orçamento')
    digitar('Próxima OS', '5')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    expect(await screen.findByText('O número da próxima OS só pode aumentar (atual: 12).')).toBeTruthy()
    expect(api.salvarConfigOrcamento).not.toHaveBeenCalled()
    expect(api.salvarConfig).not.toHaveBeenCalled()
  })

  test('Próxima OS não mexida: outro PC avançou a numeração e o salvar não falha nem a reverte', async () => {
    instalar()
    await montar()
    aba('Orçamento')
    digitar('Valor mínimo do pedido', 'R$ 40,00')
    api.lerConfigOrcamento.mockResolvedValue(ok({ ...cfgOrc, proximaOs: 20 }))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    await waitFor(() => expect(api.salvarConfigOrcamento).toHaveBeenCalled())
    expect(api.salvarConfigOrcamento.mock.calls[0][0].proximaOs).toBe(20)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  test('valor mínimo "R$ 50,00" grava 5000 centavos; formas uma por linha', async () => {
    instalar()
    await montar()
    aba('Orçamento')
    digitar('Valor mínimo do pedido', 'R$ 50,00')
    digitar('Próxima OS', '20')
    fireEvent.click(screen.getByRole('button', { name: 'Remover Cartão' }))
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar' }))
    const nova = screen.getByLabelText('Nova forma de pagamento')
    expect(document.activeElement).toBe(nova)
    fireEvent.change(nova, { target: { value: ' Boleto ' } })
    fireEvent.keyDown(nova, { key: 'Enter' })
    expect(screen.getByRole('button', { name: 'Remover Boleto' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    await waitFor(() => expect(api.salvarConfig).toHaveBeenCalledWith({ valorMinimo: 5000, passoArredondamento: 50 }))
    expect(api.salvarConfigOrcamento).toHaveBeenCalledWith({ ...cfgOrc, proximaOs: 20, formasPagamento: ['PIX', 'Boleto'] })
  })

  test('Orçamento: ajuda por campo com o exemplo do arredondamento e do prazo', async () => {
    instalar()
    await montar()
    aba('Orçamento')
    expect(screen.getByText('ex.: R$ 217,26 vira R$ 217,50')).toBeTruthy()
    expect(screen.getByText('só pode aumentar · atual: 12')).toBeTruthy()
    expect(screen.getByText(/"15 dias úteis"/)).toBeTruthy()
  })

  test('Mensagens: insere o marcador no cursor, mostra a prévia do WhatsApp e salva', async () => {
    instalar()
    await montar()
    aba('Mensagens')
    const zap = screen.getByLabelText('Mensagem do WhatsApp') as HTMLTextAreaElement
    digitar('Mensagem do WhatsApp', 'Oi , tudo bem?')
    zap.setSelectionRange(3, 3)
    fireEvent.click(screen.getAllByRole('button', { name: /Inserir \{cliente\}/ })[0])
    expect(zap.value).toBe('Oi {cliente}, tudo bem?')
    const previa = screen.getByLabelText('Como o cliente recebe')
    expect(previa.textContent).toContain('Oi Mariana, tudo bem?')
    expect(previa.textContent).toContain('Oi Mariana, sobre a OS 118')
    expect([...previa.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['Mariana', 'Mariana', '118'])
    fireEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    await waitFor(() => expect(api.salvarConfigOrcamento).toHaveBeenCalledWith({ ...cfgOrc, mensagemWhatsapp: 'Oi {cliente}, tudo bem?' }))
  })

  test('aba Banco mostra caminho e último backup; Fazer backup agora mostra o arquivo', async () => {
    instalar()
    sistema.infoBanco.mockResolvedValue(ok({ caminho: '\\\\PC\\JR\\jr-orcamentos.db', pastaBackup: 'D:\\Backups JR', backupAutomatico: true, ultimoBackup: new Date(2020, 0, 5, 8, 2).toISOString() }))
    await montar()
    aba('Banco de dados e backup')
    expect(await screen.findByDisplayValue('\\\\PC\\JR\\jr-orcamentos.db')).toBeTruthy()
    expect(screen.getByText('Conectado')).toBeTruthy()
    expect(screen.getByText('05/01/2020 às 08:02')).toBeTruthy()
    expect(screen.getByText('30 cópias')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Fazer backup agora' }))
    expect(await screen.findByText(/jr-orcamentos 2026-10-28 0802\.db/)).toBeTruthy()
  })

  test('Criar banco novo confirma antes e só então chama', async () => {
    instalar()
    await montar()
    aba('Banco de dados e backup')
    fireEvent.click(await screen.findByRole('button', { name: 'Criar banco novo numa pasta' }))
    expect(screen.getByText('O banco novo leva o cadastro, a empresa e as configurações deste computador, começa sem orçamentos e sem clientes, na OS 001. O programa vai reiniciar.')).toBeTruthy()
    expect(sistema.criarBanco).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(sistema.criarBanco).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Criar banco novo numa pasta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Escolher a pasta' }))
    await waitFor(() => expect(sistema.criarBanco).toHaveBeenCalledTimes(1))
  })

  test('trocar de banco e restaurar avisam que o programa vai reiniciar', async () => {
    instalar()
    await montar()
    aba('Banco de dados e backup')
    fireEvent.click(await screen.findByRole('button', { name: 'Escolher arquivo existente' }))
    expect(screen.getByText(/O programa vai reiniciar/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(sistema.escolherBanco).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar um backup' }))
    expect(screen.getByText(/O programa vai reiniciar/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Escolher o backup' }))
    await waitFor(() => expect(sistema.restaurarBackup).toHaveBeenCalledTimes(1))
  })

  test('configuração refeita: a aba Banco pede para conferir o backup', async () => {
    instalar()
    sistema.infoBanco.mockResolvedValue(ok({ caminho: 'X:\jr.db', pastaBackup: 'D:\Backups JR', backupAutomatico: false, revisarBackup: true, ultimoBackup: null }))
    await montar()
    aba('Banco de dados e backup')
    expect(screen.getByRole('status').textContent).toContain('Confira a pasta de backup e o backup automático')
  })

  test('Aparência troca o tema na hora, lembra neste computador e não pede para salvar', async () => {
    instalar()
    sistema.definirTema = vi.fn()
    localStorage.removeItem('jr.tema')
    await montar()
    aba('Aparência')
    expect(screen.getByRole('button', { name: 'Claro' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Salvar configurações' })).toBeNull()
    aba('Escuro')
    expect(document.documentElement.dataset.tema).toBe('escuro')
    expect(localStorage.getItem('jr.tema')).toBe('escuro')
    expect(sistema.definirTema).toHaveBeenLastCalledWith('escuro')
    expect(screen.getByRole('button', { name: 'Escuro' }).getAttribute('aria-pressed')).toBe('true')
    aba('Claro')
    expect(document.documentElement.dataset.tema).toBe('claro')
    localStorage.removeItem('jr.tema')
  })

  test('backup automático liga pelo definirBackup', async () => {
    instalar()
    await montar()
    aba('Banco de dados e backup')
    fireEvent.click(await screen.findByRole('checkbox', { name: /backup automático/ }))
    await waitFor(() => expect(sistema.definirBackup).toHaveBeenCalledWith({ backupAutomatico: true }))
  })

  test('falha de carga mostra erro, não formulário vazio', async () => {
    instalar()
    api.lerEmpresa.mockResolvedValue({ ok: false, erro: 'Banco ocupado' })
    render(<AvisoProvider><Configuracoes /></AvisoProvider>)
    expect(await screen.findByText('Não foi possível carregar as configurações.')).toBeTruthy()
    expect(screen.queryByLabelText('Nome')).toBeNull()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy()
  })

  test('sair da tela com alterações pergunta', async () => {
    instalar()
    ;(window as unknown as { api: unknown }).api = new Proxy(api, {
      get: (alvo, nome: string) => alvo[nome] ?? (async () => ({ ok: false, erro: 'x' })),
    })
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Configurações' }))
    await screen.findByLabelText('Nome')
    digitar('Nome', 'Mudou')
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu principal' })).getByRole('button', { name: 'Clientes' }))
    expect(await screen.findByText('Sair sem salvar?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect((screen.getByLabelText('Nome') as HTMLInputElement).value).toBe('Mudou')
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu principal' })).getByRole('button', { name: 'Clientes' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }))
    await waitFor(() => expect(screen.queryByLabelText('Nome')).toBeNull())
  })
})
