// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import App from '../../src/renderer/src/App'
import { lembrarMenu, menuRecolhido } from '../../src/renderer/src/menu'

beforeEach(() => {
  localStorage.clear()
  // toda chamada à api responde "erro": as telas ficam no aviso, o que importa aqui é o menu
  ;(window as unknown as { api: unknown }).api = new Proxy({}, { get: () => async () => ({ ok: false, erro: 'x' }) })
})
afterEach(() => { cleanup(); localStorage.clear() })

const app = (): HTMLElement => document.querySelector('.app') as HTMLElement
const ctrlB = (): void => { fireEvent.keyDown(window, { key: 'b', ctrlKey: true }) }

describe('menu que recolhe', () => {
  test('menuRecolhido/lembrarMenu guardam por computador (padrão: aberto)', () => {
    expect(menuRecolhido()).toBe(false)
    lembrarMenu(true)
    expect(localStorage.getItem('jr.menu')).toBe('recolhido')
    expect(menuRecolhido()).toBe(true)
    lembrarMenu(false)
    expect(menuRecolhido()).toBe(false)
  })

  test('botão no pé do menu recolhe e expande; o nome dos itens continua acessível', () => {
    render(<App />)
    const bt = screen.getByRole('button', { name: 'Recolher menu' })
    expect(bt.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(bt)
    expect(app().classList.contains('recolhido')).toBe(true)
    expect(screen.getByRole('button', { name: 'Expandir menu' }).getAttribute('aria-expanded')).toBe('false')
    expect(within(screen.getByRole('navigation', { name: 'Menu principal' })).getByRole('button', { name: 'Clientes' })).toBeTruthy()
    expect(localStorage.getItem('jr.menu')).toBe('recolhido')
  })

  test('Ctrl+B alterna e a escolha volta ao abrir de novo', () => {
    const { unmount } = render(<App />)
    ctrlB()
    expect(app().classList.contains('recolhido')).toBe(true)
    unmount()
    render(<App />)
    expect(app().classList.contains('recolhido')).toBe(true)
    ctrlB()
    expect(app().classList.contains('recolhido')).toBe(false)
  })

  test('Ctrl+B não mexe no menu com uma janela aberta', () => {
    render(<App />)
    const janela = document.createElement('div')
    janela.setAttribute('role', 'dialog')
    document.body.appendChild(janela)
    ctrlB()
    expect(app().classList.contains('recolhido')).toBe(false)
    janela.remove()
  })

  test('recolhido, o nome do item aparece ao lado ao passar o mouse; aberto, não', () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Menu principal' })
    fireEvent.mouseEnter(within(nav).getByRole('button', { name: 'Relatórios' }))
    expect(document.querySelector('.dica-menu')).toBeNull()
    ctrlB()
    fireEvent.mouseEnter(within(nav).getByRole('button', { name: 'Relatórios' }))
    const dica = document.querySelector('.dica-menu.vis')
    expect(dica?.textContent).toBe('Relatórios')
    fireEvent.mouseLeave(within(nav).getByRole('button', { name: 'Relatórios' }))
    expect(document.querySelector('.dica-menu.vis')).toBeNull()
  })
})
