// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { Wallet } from 'lucide-react'
import { describe, expect, test } from 'vitest'
import { BarraDivisao, CartaoNumero, Variacao } from '../../src/renderer/src/componentes/Visual'

describe('Visual', () => {
  test('Variacao mostra seta e porcentagem', () => {
    render(<Variacao pct={16} />)
    expect(screen.getByText('▲ 16%')).toBeTruthy()
  })
  test('Variacao null mostra traço', () => {
    render(<Variacao pct={null} />)
    expect(screen.getByText('—')).toBeTruthy()
  })
  test('BarraDivisao com total 0 não renderiza nada', () => {
    const { container } = render(<BarraDivisao partes={[{ rotulo: 'a', valor: 0, cor: 'red' }]} />)
    expect(container.innerHTML).toBe('')
  })
  test('CartaoNumero com progresso', () => {
    const { container } = render(<CartaoNumero cor="c" icone={Wallet} rotulo="Vendas" valor="R$ 1" progresso={62} />)
    const barra = Array.from(container.querySelectorAll<HTMLElement>('*')).find(e => e.style.width === '62%')
    expect(barra).toBeTruthy()
  })
})
