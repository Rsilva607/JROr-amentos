import { describe, expect, test } from 'vitest'
import { ehTecnico, traduzirErro } from '../src/shared/erros'

describe('traduzirErro', () => {
  test('banco ocupado (SQLITE_BUSY): outro computador salvando, nada perdido, espere e tente de novo', () => {
    const e = traduzirErro('SQLITE_BUSY: database is locked')
    expect(e.titulo).toBe('Não deu para salvar agora')
    expect(e.texto).toMatch(/Outro computador da loja está salvando/)
    expect(e.texto).toMatch(/Nada foi perdido/)
    expect(e.texto).toMatch(/tente de novo/)
    expect(e.detalhes).toBe('SQLITE_BUSY: database is locked')
    expect(traduzirErro('database is locked', { leitura: true }).titulo).toBe('O banco está ocupado agora')
  })

  test('banco fora de alcance: SQLITE_CANTOPEN, ENOENT no .db, caminho de rede, "Banco de dados indisponível"', () => {
    for (const bruto of [
      'SQLITE_CANTOPEN: unable to open database file',
      "ENOENT: no such file or directory, open 'D:\\JR\\jr-orcamentos.db'",
      "UNKNOWN: unknown error, open '\\\\LOJA-PC\\JR\\x'",
      'connect ETIMEDOUT 192.168.0.10:445',
    ]) {
      const e = traduzirErro(bruto)
      expect(e.titulo).toBe('Não consegui chegar ao banco de dados')
      expect(e.texto).toMatch(/computador onde fica o banco está ligado/)
      expect(e.texto).toMatch(/rede da loja/)
      expect(e.detalhes).toBe(bruto)
    }
    const ind = traduzirErro('Banco de dados indisponível')
    expect(ind.titulo).toBe('Não consegui chegar ao banco de dados')
    expect(ind.detalhes).toBeNull()
  })

  test('ENOENT que não é do banco não vira "banco fora de alcance"', () => {
    expect(traduzirErro("ENOENT: no such file or directory, open 'C:\\arte.png'").titulo).toBe('Algo deu errado')
  })

  test('sem permissão (EACCES/EPERM) e arquivo em uso (EBUSY)', () => {
    expect(traduzirErro("EACCES: permission denied, open '\\\\PC\\JR\\jr.db'").titulo).toBe('Sem permissão para usar a pasta do banco')
    expect(traduzirErro('EPERM: operation not permitted').texto).toMatch(/pasta compartilhada/)
    const ocupado = traduzirErro("EBUSY: resource busy or locked, open 'C:\\x.pdf'")
    expect(ocupado.titulo).toBe('O arquivo está em uso')
    expect(ocupado.texto).toMatch(/outro programa/)
  })

  test('PDF que não ficou pronto a tempo', () => {
    const e = traduzirErro('Não foi possível montar o PDF')
    expect(e.titulo).toBe('Não foi possível montar o PDF')
    expect(e.texto).toMatch(/Tente de novo/)
    expect(e.detalhes).toBeNull()
  })

  test('mensagem já em português vira o título, sem detalhes técnicos', () => {
    for (const m of ['Orçamento não encontrado', 'Este orçamento foi alterado em outro computador. Reabra para ver a versão atual.', 'Adicione pelo menos um item com preço antes de aprovar.']) {
      expect(traduzirErro(m)).toEqual({ titulo: m, texto: '', detalhes: null })
    }
  })

  test('erro técnico desconhecido: "Algo deu errado"; "nada foi perdido" só quando foi leitura', () => {
    const gravando = traduzirErro("TypeError: Cannot read properties of undefined (reading 'id')")
    expect(gravando.titulo).toBe('Algo deu errado')
    expect(gravando.texto).not.toMatch(/Nada foi perdido/)
    expect(gravando.texto).toMatch(/Tente de novo/)
    expect(gravando.detalhes).toMatch(/TypeError/)
    expect(traduzirErro('SqliteError: no such table: x', { leitura: true }).texto).toMatch(/Nada foi perdido/)
  })

  test('ehTecnico', () => {
    expect(ehTecnico('SQLITE_BUSY')).toBe(true)
    expect(ehTecnico('Error: x')).toBe(true)
    expect(ehTecnico('O PIN precisa ter de 4 a 8 números')).toBe(false)
    expect(ehTecnico('Endereço do WhatsApp inválido')).toBe(false)
  })
})
