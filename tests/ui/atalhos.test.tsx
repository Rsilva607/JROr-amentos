// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest'
import { focarBusca } from '../../src/renderer/src/comum'

afterEach(() => { document.body.innerHTML = '' })

describe('Ctrl+F (focarBusca)', () => {
  test('foca e seleciona a busca da tela', () => {
    document.body.innerHTML = '<main><input type="text" id="outro" /><input type="search" id="busca" value="banner" /></main>'
    focarBusca()
    const b = document.getElementById('busca') as HTMLInputElement
    expect(document.activeElement).toBe(b)
    expect([b.selectionStart, b.selectionEnd]).toEqual([0, 6])
  })
  test('com janela aberta, vai para a busca da janela (Adicionar produto), não a da tela', () => {
    document.body.innerHTML = '<input type="search" id="tela" /><div role="dialog"><input type="search" id="janela" /></div>'
    focarBusca()
    expect(document.activeElement?.id).toBe('janela')
  })
  test('janela sem busca: não mexe no foco nem vai para a busca da tela atrás', () => {
    document.body.innerHTML = '<input type="search" id="tela" /><div role="dialog"><button id="ok">OK</button></div>'
    ;(document.getElementById('ok') as HTMLButtonElement).focus()
    focarBusca()
    expect(document.activeElement?.id).toBe('ok')
  })
})
