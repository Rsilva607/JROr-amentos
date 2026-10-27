// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { CampoReais } from '../../src/renderer/src/CampoReais'
import { CampoMedida } from '../../src/renderer/src/CampoMedida'

describe('CampoReais', () => {
  test('"1.234,56" chama onChange(123456)', () => {
    const onChange = vi.fn()
    render(<CampoReais rotulo="Custo" valor={null} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Custo'), { target: { value: '1.234,56' } })
    expect(onChange).toHaveBeenLastCalledWith(123456)
  })

  test('"abc" chama onChange(null) e marca o campo como inválido', () => {
    const onChange = vi.fn()
    render(<CampoReais rotulo="Custo" valor={null} onChange={onChange} />)
    const campo = screen.getByLabelText('Custo')
    fireEvent.change(campo, { target: { value: 'abc' } })
    expect(onChange).toHaveBeenLastCalledWith(null)
    expect(campo.getAttribute('aria-invalid')).toBe('true')
  })

  test('mostra o valor formatado ao sair do campo', () => {
    render(<CampoReais rotulo="Custo" valor={null} onChange={() => {}} />)
    const campo = screen.getByLabelText('Custo') as HTMLInputElement
    fireEvent.change(campo, { target: { value: '60' } })
    fireEvent.blur(campo)
    expect(campo.value).toBe('60,00')
  })

  test('mostra o valor recebido formatado', () => {
    render(<CampoReais rotulo="Custo" valor={123456} onChange={() => {}} />)
    expect((screen.getByLabelText('Custo') as HTMLInputElement).value).toBe('1.234,56')
  })
})

describe('CampoMedida', () => {
  test('"1,5" chama onChange(1.5)', () => {
    const onChange = vi.fn()
    render(<CampoMedida rotulo="Largura" valor={null} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Largura'), { target: { value: '1,5' } })
    expect(onChange).toHaveBeenLastCalledWith(1.5)
  })
})
