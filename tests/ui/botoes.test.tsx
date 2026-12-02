// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { BotaoImpressao, BotaoPonto, TEMPOS, useAndamento } from '../../src/renderer/src/componentes/Botoes'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

function comAnimacao(): void {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.useFakeTimers()
}
const passar = async (ms: number): Promise<void> => { await act(async () => { await vi.advanceTimersByTimeAsync(ms) }) }

describe('useAndamento (WhatsApp e PDFs)', () => {
  test('deu certo: saindo → trabalhando → feito (✓) → voltando → pronto', async () => {
    comAnimacao()
    const { result } = renderHook(() => useAndamento(350))
    let terminar!: (ok: boolean) => void
    const tarefa = vi.fn(() => new Promise<boolean>((r) => { terminar = r }))
    act(() => { void result.current.rodar(tarefa) })
    expect(tarefa).toHaveBeenCalledTimes(1) // a tarefa começa na hora, junto com a animação
    expect(result.current.estado).toBe('saindo')
    expect(result.current.ocupado).toBe(true)
    await passar(350)
    expect(result.current.estado).toBe('trabalhando')
    // outro clique enquanto trabalha não roda a tarefa de novo
    act(() => { void result.current.rodar(tarefa) })
    expect(tarefa).toHaveBeenCalledTimes(1)
    await act(async () => { terminar(true) })
    await passar(TEMPOS.minimo) // fica no mínimo 1,1 s mostrando o andamento
    expect(result.current.estado).toBe('feito')
    await passar(TEMPOS.feito)
    expect(result.current.estado).toBe('voltando')
    await passar(TEMPOS.volta)
    expect(result.current.estado).toBe('pronto')
    expect(result.current.ocupado).toBe(false)
  })

  test('"Salvar como" cancelado ou erro: volta direto ao normal, sem ✓', async () => {
    comAnimacao()
    const { result } = renderHook(() => useAndamento(350))
    const vistos: string[] = []
    act(() => { void result.current.rodar(async () => false) })
    for (let t = 0; t < 2000; t += 50) { vistos.push(result.current.estado); await passar(50) }
    expect(vistos).not.toContain('feito')
    expect(vistos).toContain('voltando')
    expect(result.current.estado).toBe('pronto')
  })

  test('tarefa que rejeita conta como erro', async () => {
    comAnimacao()
    const { result } = renderHook(() => useAndamento(100))
    act(() => { void result.current.rodar(async () => { throw new Error('x') }) })
    await passar(2000)
    expect(result.current.estado).toBe('pronto')
  })

  test('sem animação: só fica ocupado enquanto a tarefa roda', async () => {
    const { result } = renderHook(() => useAndamento())
    let terminar!: (ok: boolean) => void
    act(() => { void result.current.rodar(() => new Promise<boolean>((r) => { terminar = r })) })
    expect(result.current.estado).toBe('pronto')
    expect(result.current.ocupado).toBe(true)
    await act(async () => { terminar(true) })
    expect(result.current.ocupado).toBe(false)
  })
})

describe('botões', () => {
  test('PDF: nome acessível só com o rótulo em uso; aria-busy enquanto gera', () => {
    const { rerender } = render(<BotaoImpressao estado="pronto" ocupado={false} rotulo="PDF do cliente" kbd="Ctrl+P" feito="PDF salvo" onClick={() => {}} />)
    const b = screen.getByRole('button', { name: 'PDF do cliente Ctrl+P' })
    expect(b.getAttribute('aria-busy')).toBeNull()
    rerender(<BotaoImpressao estado="trabalhando" ocupado rotulo="PDF do cliente" kbd="Ctrl+P" feito="PDF salvo" onClick={() => {}} />)
    expect(screen.getByRole('button', { name: /Gerando…/ }).getAttribute('aria-busy')).toBe('true')
  })

  test('ponto final: a cópia do rótulo (tinta) fica fora do nome acessível', () => {
    const clique = vi.fn()
    render(<BotaoPonto onClick={clique}>Salvar <span className="kbd">Ctrl+S</span></BotaoPonto>)
    fireEvent.click(screen.getByRole('button', { name: 'Salvar Ctrl+S' }))
    expect(clique).toHaveBeenCalled()
  })
})
