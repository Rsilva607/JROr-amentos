// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider } from '../../src/renderer/src/aviso'
import BancoIndisponivel from '../../src/renderer/src/telas/BancoIndisponivel'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const CAMINHO = '\\\\PC-JOSEVALDO\\JR-Dados\\jr-orcamentos.db'
const MENSAGEM = `Não foi possível abrir o banco de dados em ${CAMINHO}. Verifique se o computador onde ele fica está ligado e na rede.`

function montar(): { tentarDeNovo: ReturnType<typeof vi.fn>; escolherBanco: ReturnType<typeof vi.fn> } {
  const tentarDeNovo = vi.fn(async () => ({ ok: true, valor: undefined }))
  const escolherBanco = vi.fn(async () => ({ ok: true, valor: null }))
  ;(window as unknown as { sistema: unknown }).sistema = { tentarDeNovo, escolherBanco }
  render(
    <AvisoProvider>
      <BancoIndisponivel caminho={CAMINHO} mensagem={MENSAGEM} />
    </AvisoProvider>
  )
  return { tentarDeNovo, escolherBanco }
}

describe('BancoIndisponivel', () => {
  test('mostra o caminho e a mensagem do motivo', () => {
    montar()
    expect(screen.getByRole('heading', { name: /banco de dados indisponível/i })).toBeTruthy()
    expect(screen.getByTestId('caminho-banco').textContent).toBe(CAMINHO)
    expect(screen.getByText(/ligado e na rede/)).toBeTruthy()
  })

  test('"Tentar de novo" chama tentarDeNovo uma vez, mesmo com clique duplo', async () => {
    const { tentarDeNovo } = montar()
    const botao = screen.getByRole('button', { name: 'Tentar de novo' })
    fireEvent.click(botao); fireEvent.click(botao)
    await waitFor(() => expect(tentarDeNovo).toHaveBeenCalledTimes(1))
  })

  test('"Escolher outro arquivo…" chama escolherBanco', async () => {
    const { escolherBanco } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Escolher outro arquivo…' }))
    await waitFor(() => expect(escolherBanco).toHaveBeenCalledTimes(1))
  })

  test('erro do main aparece como aviso e o botão volta a funcionar', async () => {
    const { escolherBanco } = montar()
    escolherBanco.mockResolvedValueOnce({ ok: false, erro: 'O arquivo x não é um banco do JR Orçamentos.' })
    fireEvent.click(screen.getByRole('button', { name: 'Escolher outro arquivo…' }))
    await waitFor(() => expect(screen.getByText(/não é um banco do JR/)).toBeTruthy())
    await waitFor(() => expect((screen.getByRole('button', { name: 'Escolher outro arquivo…' }) as HTMLButtonElement).disabled).toBe(false))
  })
})
