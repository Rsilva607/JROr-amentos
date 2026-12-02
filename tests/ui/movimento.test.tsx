// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { formatarReais } from '@shared/dinheiro'
import { contagem, Numero, Rolante, semMovimento } from '../../src/renderer/src/movimento'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

/** Simula o Windows com animações ligadas (ou "reduzir animações"). */
function animacoes(reduzir: boolean): void {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduzir && q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
}

describe('contagem', () => {
  test('começa no valor anterior, termina exatamente no novo e desacelera no fim', () => {
    expect(contagem(0, 1000, 0, 650)).toBe(0)
    expect(contagem(0, 1000, 650, 650)).toBe(1000)
    expect(contagem(0, 1000, 9999, 650)).toBe(1000)
    const meio = contagem(0, 1000, 325, 650)
    expect(meio).toBeGreaterThan(500) // ease-out: metade do tempo já passou da metade do caminho
    expect(contagem(500, 200, 650, 650)).toBe(200) // também conta para baixo
  })
})

describe('Numero', () => {
  test('sem animação (testes / reduzir animações) já nasce com o texto final igual ao formatado', () => {
    expect(semMovimento()).toBe(true)
    render(<Numero valor={1234567} formatar={formatarReais} />)
    expect(screen.getByText('R$ 12.345,67')).toBeTruthy()
  })

  test('com "reduzir animações" ligado, troca direto para o valor novo', () => {
    animacoes(true)
    const { rerender, container } = render(<Numero valor={10} />)
    expect(container.textContent).toBe('10')
    rerender(<Numero valor={42} />)
    expect(container.textContent).toBe('42')
  })

  test('com animação, conta do zero até o valor e termina no texto exato', () => {
    animacoes(false)
    let agora = 0
    const quadros: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { quadros.push(f); return quadros.length })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.spyOn(performance, 'now').mockImplementation(() => agora)
    const rodar = (t: number): void => { agora = t; act(() => { const fs = quadros.splice(0); fs.forEach((f) => f(t)) }) }

    const { container } = render(<Numero valor={123456} formatar={formatarReais} />)
    expect(container.textContent).toBe('R$ 0,00')
    rodar(300)
    const meio = container.textContent ?? ''
    expect(meio).not.toBe('R$ 0,00')
    expect(meio).not.toBe('R$ 1.234,56')
    expect(meio).toMatch(/^R\$ [\d.]+,\d{2}$/) // valores do meio no mesmo formato, centavos inteiros
    rodar(700)
    expect(container.textContent).toBe('R$ 1.234,56')
  })
})

describe('aviso que sai deslizando', () => {
  test('ao fechar fica na tela (classe "sai") até a animação acabar; sem animação some na hora', async () => {
    const { AvisoProvider, useAviso } = await import('../../src/renderer/src/aviso')
    const { fireEvent } = await import('@testing-library/react')
    function Botao(): React.JSX.Element { const { informar } = useAviso(); return <button type="button" onClick={() => informar('Orçamento salvo')}>avisar</button> }
    animacoes(false)
    vi.useFakeTimers()
    render(<AvisoProvider><Botao /></AvisoProvider>)
    fireEvent.click(screen.getByText('avisar'))
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }))
    expect(screen.getByRole('status').classList.contains('sai')).toBe(true)
    act(() => { vi.advanceTimersByTime(250) })
    expect(screen.queryByRole('status')).toBeNull()
    vi.unstubAllGlobals()
    fireEvent.click(screen.getByText('avisar'))
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }))
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('Rolante (total que rola)', () => {
  test('com animação, os dígitos giram na mesma coluna (os nós ficam) e o leitor de tela lê o valor', () => {
    animacoes(false)
    const { container, rerender } = render(<Rolante texto="R$ 419,00" />)
    const colunas = Array.from(container.querySelectorAll('.d'))
    expect(colunas).toHaveLength(5)
    expect(container.querySelector('.so-leitor')?.textContent).toBe('R$ 419,00')
    rerender(<Rolante texto="R$ 552,00" />)
    const depois = Array.from(container.querySelectorAll('.d'))
    depois.forEach((d, i) => expect(d).toBe(colunas[i]))   // trocar o nó cortaria a transição
    expect((depois[0].querySelector('.fita') as HTMLElement).style.transform).toBe('translateY(-50%)')
    rerender(<Rolante texto="R$ 1.552,00" />)
    const mais = Array.from(container.querySelectorAll('.d'))
    expect(mais).toHaveLength(6)
    expect(mais[mais.length - 1]).toBe(colunas[colunas.length - 1])   // casadas pela direita: centavos no lugar
  })

  test('sem animação, só o texto', () => {
    animacoes(true)
    const { container } = render(<Rolante texto="R$ 419,00" />)
    expect(container.textContent).toBe('R$ 419,00')
  })
})

describe('avisos em 4 tipos', () => {
  test('ok some sozinho depois de 6 s (pausa com o mouse em cima); erro fica; no máximo 3 na tela', async () => {
    const { AvisoProvider, useAviso } = await import('../../src/renderer/src/aviso')
    const { fireEvent } = await import('@testing-library/react')
    function Botoes(): React.JSX.Element {
      const { avisar, tentar } = useAviso()
      return (
        <>
          <button type="button" onClick={() => avisar('ok', 'Orçamento salvo', { texto: 'Nº 994' })}>ok</button>
          <button type="button" onClick={() => void tentar(Promise.resolve({ ok: false, erro: 'falhou' }))}>erro</button>
        </>
      )
    }
    vi.useFakeTimers()
    render(<AvisoProvider><Botoes /></AvisoProvider>)
    fireEvent.click(screen.getByText('ok'))
    const ok = screen.getByRole('status')
    expect(ok.classList.contains('ok')).toBe(true)
    expect(ok.textContent).toContain('Nº 994')
    fireEvent.mouseEnter(ok)
    act(() => { vi.advanceTimersByTime(7000) })
    expect(screen.getByRole('status')).toBe(ok)
    fireEvent.mouseLeave(ok)
    act(() => { vi.advanceTimersByTime(6100) })
    expect(screen.queryByRole('status')).toBeNull()

    await act(async () => { fireEvent.click(screen.getByText('erro')) })
    act(() => { vi.advanceTimersByTime(10000) })
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText('ok'))
    // no máximo 3: sai o aviso comum mais velho, o erro (com "Tentar de novo") fica
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getAllByRole('status').filter((s) => !s.className.includes('saindo'))).toHaveLength(2)
  })
})
