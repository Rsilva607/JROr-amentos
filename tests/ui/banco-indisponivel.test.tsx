// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import BancoIndisponivel, { semAlcance } from '../../src/renderer/src/telas/BancoIndisponivel'

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers() })

const CAMINHO = '\\\\PC-JOSEVALDO\\JR-Dados\\jr-orcamentos.db'
const MENSAGEM = `Não foi possível abrir o banco de dados em ${CAMINHO}. Verifique se o computador onde ele fica está ligado e na rede.`
const DANIFICADA = 'A configuração deste computador (config-local.json) está danificada. Escolha o arquivo do banco de novo.'

function montar(motivo: 'inacessivel' | 'configuracao' | undefined = 'inacessivel', mensagem = MENSAGEM): { tentarDeNovo: ReturnType<typeof vi.fn>; escolherBanco: ReturnType<typeof vi.fn> } {
  const tentarDeNovo = vi.fn(async () => ({ ok: true, valor: undefined }))
  const escolherBanco = vi.fn(async () => ({ ok: true, valor: null }))
  ;(window as unknown as { sistema: unknown }).sistema = { tentarDeNovo, escolherBanco }
  render(
    <AvisoProvider>
      <BancoIndisponivel caminho={CAMINHO} mensagem={mensagem} motivo={motivo} />
    </AvisoProvider>
  )
  return { tentarDeNovo, escolherBanco }
}

describe('BancoIndisponivel', () => {
  test('banco fora de alcance: título, "estão guardados", o que conferir e o caminho', () => {
    montar()
    expect(screen.getByRole('heading', { name: 'Não consegui abrir o banco de dados' })).toBeTruthy()
    expect(screen.getByText(/Os orçamentos estão guardados/)).toBeTruthy()
    expect(screen.getByText(/computador onde fica o banco/)).toBeTruthy()
    expect(screen.getByText(/tentando de novo em/)).toBeTruthy()
    expect(screen.getByTestId('caminho-banco').textContent).toBe(CAMINHO)
  })

  test('configuração danificada: mostra a mensagem certa, sem "estão guardados" nem tentativa automática', () => {
    montar('configuracao', DANIFICADA)
    expect(screen.getByText(DANIFICADA)).toBeTruthy()
    expect(screen.queryByText(/estão guardados/)).toBeNull()
    expect(screen.queryByText(/tentando de novo em/)).toBeNull()
  })

  test('semAlcance: pelo motivo; sem motivo, pelo texto do erro', () => {
    expect(semAlcance('inacessivel', '')).toBe(true)
    expect(semAlcance('configuracao', '')).toBe(false)
    expect(semAlcance('versaoNova', '')).toBe(false)
    expect(semAlcance(undefined, 'SQLITE_BUSY: database is locked')).toBe(true)
    expect(semAlcance(undefined, "ENOENT: no such file or directory, open '\\\\PC\\JR\\jr.db'")).toBe(true)
    expect(semAlcance(undefined, 'Disco cheio')).toBe(false)
  })

  test('tenta sozinho a cada 10 s, com contagem, e uma tentativa por vez', async () => {
    vi.useFakeTimers()
    let terminar!: () => void
    const { tentarDeNovo } = montar()
    tentarDeNovo.mockImplementation(() => new Promise((r) => { terminar = () => r({ ok: true, valor: undefined }) }))
    expect(screen.getByText('10')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(3000) })
    expect(screen.getByText('7')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(7000) })
    expect(tentarDeNovo).toHaveBeenCalledTimes(1)
    expect(screen.getByText('tentando agora')).toBeTruthy()
    // enquanto a tentativa roda, a contagem para e não começa outra
    act(() => { vi.advanceTimersByTime(30000) })
    expect(tentarDeNovo).toHaveBeenCalledTimes(1)
    await act(async () => { terminar() })
    expect(screen.getByText('10')).toBeTruthy()
    act(() => { vi.advanceTimersByTime(10000) })
    expect(tentarDeNovo).toHaveBeenCalledTimes(2)
  })

  test('"Tentar de novo" chama tentarDeNovo uma vez, mesmo com clique duplo', async () => {
    const { tentarDeNovo } = montar()
    const botao = screen.getByRole('button', { name: 'Tentar de novo' })
    fireEvent.click(botao); fireEvent.click(botao)
    await waitFor(() => expect(tentarDeNovo).toHaveBeenCalledTimes(1))
  })

  test('"Escolher outro arquivo" chama escolherBanco', async () => {
    const { escolherBanco } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Escolher outro arquivo' }))
    await waitFor(() => expect(escolherBanco).toHaveBeenCalledTimes(1))
  })

  test('erro do main aparece como aviso e o botão volta a funcionar', async () => {
    const { escolherBanco } = montar()
    escolherBanco.mockResolvedValueOnce({ ok: false, erro: 'O arquivo x não é um banco do JR Orçamentos.' })
    fireEvent.click(screen.getByRole('button', { name: 'Escolher outro arquivo' }))
    await waitFor(() => expect(screen.getByText(/não é um banco do JR/)).toBeTruthy())
    await waitFor(() => expect((screen.getByRole('button', { name: 'Escolher outro arquivo' }) as HTMLButtonElement).disabled).toBe(false))
  })
})
