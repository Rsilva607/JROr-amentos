// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { AvisoProvider, useAviso } from '../../src/renderer/src/aviso'
import type { OpcoesErro } from '../../src/renderer/src/aviso'
import { Carregando, ESPERA } from '../../src/renderer/src/componentes/Estados'
import Orcamentos from '../../src/renderer/src/telas/Orcamentos'

afterEach(() => { cleanup(); vi.useRealTimers(); delete (window as unknown as { api?: unknown }).api })

describe('Carregando', () => {
  test('nada antes de 0,3 s; depois o esqueleto; depois de 4 s avisa que o banco está lento', () => {
    vi.useFakeTimers()
    const { container } = render(<Carregando />)
    expect(container.querySelectorAll('.esq-linha')).toHaveLength(0)
    act(() => { vi.advanceTimersByTime(ESPERA.mostrar) })
    expect(container.querySelectorAll('.esq-linha')).toHaveLength(4)
    expect(container.querySelector('.barra-topo')).toBeTruthy()
    expect(screen.queryByText(/mais lento que o normal/)).toBeNull()
    act(() => { vi.advanceTimersByTime(ESPERA.lento) })
    expect(screen.getByText('Ainda carregando. O banco na rede está mais lento que o normal.')).toBeTruthy()
  })
})

describe('Orçamentos: tela vazia', () => {
  const instalar = (lista: unknown[]): void => {
    ;(window as unknown as { api: unknown }).api = new Proxy({}, { get: (_, n) => async () => ({ ok: true, valor: n === 'listarOrcamentos' ? lista : [] }) })
  }
  test('sem nenhum orçamento: "Nenhum orçamento ainda" com o botão Novo orçamento', async () => {
    instalar([])
    const onNovo = vi.fn()
    render(<AvisoProvider><Orcamentos onNovo={onNovo} onAbrir={vi.fn()} /></AvisoProvider>)
    expect(await screen.findByText('Nenhum orçamento ainda')).toBeTruthy()
    expect(document.querySelector('.tintas')).toBeTruthy() // os pingos CMYK só aqui
    fireEvent.click(within(document.querySelector('.estado-vazio') as HTMLElement).getByRole('button', { name: 'Novo orçamento Ctrl+N' }))
    expect(onNovo).toHaveBeenCalled()
  })
  test('busca sem resultado diz o termo e limpa', async () => {
    instalar([{ id: 1, os: 1, data: '2026-11-30', clienteId: 1, clienteNome: 'Padaria Pão Dourado', telefone: '', atendente: 'Ana', total: 1000, status: 'aguardando', resumoItens: 'Banner', ultimoEnvio: null, aprovadoEm: null, entregueEm: null, validadeDias: 15 }])
    render(<AvisoProvider><Orcamentos onNovo={vi.fn()} onAbrir={vi.fn()} /></AvisoProvider>)
    await screen.findAllByText('Padaria Pão Dourado')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fachada' } })
    expect(screen.getByText('Nada encontrado para “fachada”')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
    expect(screen.getAllByText('Padaria Pão Dourado').length).toBeGreaterThan(0)
  })
})

describe('aviso de erro', () => {
  function Disparar({ erro, opcoes }: { erro: string; opcoes?: OpcoesErro }): React.JSX.Element {
    const { chamar } = useAviso()
    return <button type="button" onClick={() => void chamar(Promise.resolve({ ok: false as const, erro }), opcoes)}>disparar</button>
  }
  test('erro técnico: título em português, texto, "Tentar de novo" e o técnico em Detalhes', async () => {
    const denovo = vi.fn()
    render(<AvisoProvider><Disparar erro="SQLITE_BUSY: database is locked" opcoes={{ tentarDeNovo: denovo }} /></AvisoProvider>)
    fireEvent.click(screen.getByText('disparar'))
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain('Não deu para salvar agora')
    expect(aviso.textContent).toContain('Nada foi perdido')
    expect(aviso.querySelector('details code')?.textContent).toBe('SQLITE_BUSY: database is locked')
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(denovo).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
  test('mensagem já amigável: vira o título, sem Detalhes nem Tentar de novo', async () => {
    render(<AvisoProvider><Disparar erro="Orçamento não encontrado" /></AvisoProvider>)
    fireEvent.click(screen.getByText('disparar'))
    const aviso = await screen.findByRole('alert')
    expect(aviso.querySelector('.titulo')?.textContent).toBe('Orçamento não encontrado')
    expect(aviso.querySelector('details')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
  })
})
