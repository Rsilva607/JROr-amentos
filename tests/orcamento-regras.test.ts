import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, test } from 'vitest'
import { calcularItem } from '@shared/motor/item'
import type { ItemEntrada } from '@shared/motor/item'
import { seedParaCadastro } from '@shared/seed'
import type { SeedJson } from '@shared/seed'
import {
  divisaoValor, ehOs, formatarData, itemDoCalculo, linkWhatsapp, mensagemWhatsapp, nomeArquivoPdf, orcamentoVazio, prazoPadrao,
  buscaCasaOs, formatarOs, recalcular, resumir, telefoneWhatsapp, validadeAte,
} from '@shared/orcamento'
import type { Cliente, ItemOrcamento, Orcamento } from '@shared/orcamento'

const json = JSON.parse(readFileSync(resolve(__dirname, '../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(json)
const cfgOrc = json.configOrcamento
const produtos = [...cad.produtos.values()]
const prodPorNome = (n: string) => {
  const p = produtos.find((x) => x.nome === n)
  if (!p) throw new Error(n)
  return p
}
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
function item(nome: string, e: Partial<ItemEntrada>, c = cad): ItemOrcamento {
  const p = prodPorNome(nome)
  const entrada = { ...vazio, produtoId: p.id, ...e }
  return itemDoCalculo(entrada, calcularItem(entrada, c), p)
}
const base = (): Orcamento => orcamentoVazio(cfgOrc, 'Josevaldo', '2026-10-27')
const cli: Cliente = { id: null, nome: '', documento: '', telefone: '', rua: '', numero: '', bairro: '', cidade: '' }

const orcCamisetas: Orcamento = {
  ...base(), entradaPct: 70,
  itens: [item('Camiseta sublimação manga curta', { quantidade: 38 }), item('Camiseta sublimação manga longa', { quantidade: 9 })],
}

describe('orçamento: regras', () => {
  test('orcamentoVazio usa a config', () => {
    const o = base()
    expect(o).toMatchObject({ id: null, os: null, data: '2026-10-27', atendente: 'Josevaldo', status: 'aguardando', itens: [], validadeDias: 30, versao: 0 })
    expect(o.pagamento).toEqual([])
  })
  test('resumir', () => {
    const r = resumir(orcCamisetas, cad.config)
    expect(r).toMatchObject({ total: 248500, entrada: 173950, restante: 74550, itensValidos: 2 })
    expect(r.lucro).toBe(orcCamisetas.itens.reduce((s, i) => s + i.calculado.maoDeObra, 0))
  })
  test('divisaoValor: material, instalação/arte e o resto é mão de obra', () => {
    const o: Orcamento = { ...base(), itens: [orcCamisetas.itens[0], item('Cavalete', { larguraCm: 70, alturaCm: 100, instalacao: 5000, arte: 3000 })] }
    const r = resumir(o, cad.config)
    const d = divisaoValor(o, r)
    expect(d.material).toBe(o.itens[0].calculado.material + o.itens[1].calculado.material)
    expect(d.extras).toBe(8000)
    expect(d.maoDeObra).toBe(r.total - d.material - d.extras)
    expect(d.maoDeObra).toBeGreaterThan(0)
  })
  test('mão de obra em R$ entra no lucro e não em instalação/arte', () => {
    const cav = item('Cavalete', { larguraCm: 70, alturaCm: 100, instalacao: 5000, arte: 3000, maoDeObraValor: 4000 })
    const o: Orcamento = { ...base(), itens: [cav] }
    const r = resumir(o, cad.config)
    expect(cav.calculado.maoDeObraValor).toBe(4000)
    expect(r.lucro).toBe(cav.calculado.maoDeObra + 4000 + r.ajusteMinimo)
    const d = divisaoValor(o, r)
    expect(d.extras).toBe(8000)
    expect(d.maoDeObra).toBe(r.total - d.material - 8000)
  })
  test('resumir: item gravado antes da mão de obra em R$ (sem o campo) conta 0', () => {
    const velho = orcCamisetas.itens[0]
    const { maoDeObraValor: _, ...calc } = velho.calculado
    const o: Orcamento = { ...base(), itens: [{ ...velho, calculado: calc }] }
    expect(resumir(o, cad.config).lucro).toBe(velho.calculado.maoDeObra)
  })
  test('divisaoValor: desconto grande zera a mão de obra (nunca negativa)', () => {
    const o: Orcamento = { ...orcCamisetas, desconto: { tipo: 'pct', valor: 90 } }
    expect(divisaoValor(o, resumir(o, cad.config)).maoDeObra).toBe(0)
  })
  test('resumir ignora item sem total', () => {
    const ruim: ItemOrcamento = { ...orcCamisetas.itens[0], calculado: { ...orcCamisetas.itens[0].calculado, total: null } }
    expect(resumir({ ...orcCamisetas, itens: [ruim, orcCamisetas.itens[1]] }, cad.config)).toMatchObject({ itensValidos: 1, subtotal: 58500 })
  })
  test('itemDoCalculo', () => {
    const it = orcCamisetas.itens[0]
    expect(it).toMatchObject({ origem: 'terceirizado', produtoNome: 'Camiseta sublimação manga curta', ocultarUnitario: false })
    expect(it.descricao).toBe(it.calculado.descricao)
    expect(it.chave).toMatch(/[0-9a-f-]{36}/)
    expect(() => itemDoCalculo(it.entrada, { ...it.calculado, total: null }, prodPorNome('Cavalete'))).toThrow('Item sem preço válido')
    const livre = itemDoCalculo({ ...vazio, descricaoLivre: 'Serviço', precoManual: 1000 }, calcularItem({ ...vazio, descricaoLivre: 'Serviço', precoManual: 1000 }, cad), null)
    expect(livre).toMatchObject({ origem: 'livre', produtoNome: null })
  })
  test('telefone e link', () => {
    expect(telefoneWhatsapp('(67) 99812-4410')).toBe('5567998124410')
    expect(telefoneWhatsapp('+55 67 99812-4410')).toBe('5567998124410')
    expect(telefoneWhatsapp('67998124410')).toBe('5567998124410')
    expect(telefoneWhatsapp('55991234567')).toBe('5555991234567')
    expect(telefoneWhatsapp('998124410')).toBeNull()
    expect(telefoneWhatsapp('')).toBeNull()
    expect(linkWhatsapp('(67) 99812-4410', 'Olá & até')).toBe('https://wa.me/5567998124410?text=Ol%C3%A1%20%26%20at%C3%A9')
    expect(linkWhatsapp('123', 'x')).toBeNull()
  })
  test('mensagem', () => {
    const o = { ...base(), os: 981, cliente: { ...cli, nome: 'Erika Vilhalva' } }
    expect(mensagemWhatsapp('Olá, {cliente}! OS {os}: {total}', o, 58000)).toBe('Olá, Erika! OS 981: R$ 580,00')
    expect(mensagemWhatsapp('Olá, {cliente}!', { ...o, cliente: cli }, 0)).toBe('Olá, tudo bem!')
  })
  test('buscaCasaOs: compara como número; só zeros não acha nada', () => {
    const achadas = (q: string): number[] => [1, 8, 12, 80, 87, 89, 100, 800, 870, 981].filter((os) => buscaCasaOs(os, q))
    expect(achadas('0')).toEqual([])
    expect(achadas('000')).toEqual([])
    expect(achadas('87')).toEqual([87, 870])
    expect(achadas('087')).toEqual([87])
    expect(achadas('8')).toEqual([8, 80, 87, 89, 800, 870])
    expect(achadas('1')).toEqual([1, 12, 100])
    expect(achadas('01')).toEqual([1, 12])
    expect(achadas('001')).toEqual([1])
    expect(achadas(' 981 ')).toEqual([981])
    expect(achadas('81')).toEqual([])   // não acha pelo meio do número
    expect(achadas('ana')).toEqual([])
    expect(achadas('')).toEqual([])
  })
  test('formatarOs: no mínimo 3 dígitos', () => {
    expect([1, 42, 999, 1000].map(formatarOs)).toEqual(['001', '042', '999', '1000'])
    expect(mensagemWhatsapp('OS {os}', { ...base(), os: 7 }, 0)).toBe('OS 007')
    expect(nomeArquivoPdf({ ...base(), os: 7, cliente: cli })).toBe('Orcamento-007.pdf')
  })
  test('nome do PDF', () => {
    const o = { ...base(), os: 981 }
    expect(nomeArquivoPdf({ ...o, cliente: { ...cli, nome: 'Grupo É os Guri/Pai: "VIP"' } })).toBe('Orcamento-981-Grupo-E-os-Guri-Pai-VIP.pdf')
    expect(nomeArquivoPdf({ ...o, cliente: cli })).toBe('Orcamento-981.pdf')
    expect(nomeArquivoPdf({ ...o, cliente: { ...cli, nome: 'A'.repeat(60) } })).toBe(`Orcamento-981-${'A'.repeat(40)}.pdf`)
  })
  test('aprovado vira Ordem de Serviço com o mesmo número; voltar para aguardando volta a ser orçamento', () => {
    expect((['aguardando', 'producao', 'entregue', 'cancelado'] as const).map(ehOs)).toEqual([false, true, true, false])
    const o = { ...base(), os: 981, cliente: { ...cli, nome: 'Erika Vilhalva' } }
    expect(nomeArquivoPdf({ ...o, status: 'producao' })).toBe('OS-981-Erika-Vilhalva.pdf')
    expect(nomeArquivoPdf({ ...o, status: 'entregue', cliente: cli })).toBe('OS-981.pdf')
    expect(nomeArquivoPdf({ ...o, status: 'cancelado' })).toBe('Orcamento-981-Erika-Vilhalva.pdf')
  })
  test('validade e data', () => {
    expect(validadeAte({ ...base(), data: '2026-10-27', validadeDias: 30 })).toBe('2026-11-26')
    expect(validadeAte({ ...base(), data: '2026-12-20', validadeDias: 15 })).toBe('2027-01-04')
    expect(formatarData('2026-10-27')).toBe('27/10/2026')
  })
  test('prazo padrão', () => {
    const o = { ...base(), itens: [item('Cartão 4x0', { quantidade: 1000, loteQtd: 1000 })] }
    expect(prazoPadrao(o, produtos, cfgOrc)).toBe('5 dias úteis após a confirmação do sinal')
    expect(prazoPadrao(base(), produtos, cfgOrc)).toBe('')
    const misto = { ...o, itens: [...o.itens, item('Cavalete', { larguraCm: 70, alturaCm: 100 })] }
    expect(prazoPadrao(misto, produtos, cfgOrc)).toBe('5 dias úteis após a confirmação do sinal')
  })
  test('recalcular com custos novos', () => {
    const cavalete = item('Cavalete', { larguraCm: 70, alturaCm: 100 })
    const manual = item('Cavalete', { larguraCm: 70, alturaCm: 100, precoManual: 30000 })
    const livre = itemDoCalculo({ ...vazio, descricaoLivre: 'x', precoManual: 500 }, calcularItem({ ...vazio, descricaoLivre: 'x', precoManual: 500 }, cad), null)
    const o: Orcamento = { ...base(), itens: [cavalete, manual, livre] }
    const novo = seedParaCadastro(JSON.parse(JSON.stringify(json)) as SeedJson)
    for (const m of novo.materiais.values()) if (m.nome === 'Lona brilho') m.custoCompra = 3500
    const { orcamento, diferencas } = recalcular(o, novo)
    expect(diferencas).toHaveLength(1)
    expect(diferencas[0]).toMatchObject({ chave: cavalete.chave })
    expect(diferencas[0].depois!).toBeGreaterThan(diferencas[0].antes!)
    expect(orcamento.itens[1]).toEqual(manual)
    expect(orcamento.itens[2]).toEqual(livre)
    expect(orcamento.itens[0].chave).toBe(cavalete.chave)
  })
  test('recalcular preserva descrição editada', () => {
    const c = { ...item('Cavalete', { larguraCm: 70, alturaCm: 100 }) }
    c.descricao = 'Meu texto'
    const { orcamento } = recalcular({ ...base(), itens: [c] }, cad)
    expect(orcamento.itens[0].descricao).toBe('Meu texto')
    expect(orcamento.itens[0].calculado.descricao).toBe(c.calculado.descricao)
  })
  test('resumir usa o valor mínimo congelado do orçamento; sem ele, o da config', () => {
    const e = { ...vazio, descricaoLivre: 'x', precoManual: 1000 }
    const barato = { ...base(), itens: [itemDoCalculo(e, calcularItem(e, cad), null)] }
    expect(resumir({ ...barato, valorMinimo: 8000 }, { ...cad.config, valorMinimo: 5000 }).total).toBe(8000)
    expect(resumir({ ...barato, valorMinimo: 8000 }, { ...cad.config, valorMinimo: 2000 }).total).toBe(8000)
    expect(resumir(barato, { ...cad.config, valorMinimo: 5000 }).total).toBe(5000)
  })
  test('orcamentoVazio não congela mínimo (vem da config ao salvar)', () => {
    expect(base().valorMinimo).toBeUndefined()
  })
  test('recalcular atualiza o valor mínimo para o da config atual', () => {
    const o: Orcamento = { ...base(), valorMinimo: 1234, itens: [item('Cavalete', { larguraCm: 70, alturaCm: 100 })] }
    expect(recalcular(o, cad).orcamento.valorMinimo).toBe(cad.config.valorMinimo)
  })
  test('recalcular mantém o item antigo quando o novo cálculo fica sem preço', () => {
    const c = item('Cavalete', { larguraCm: 70, alturaCm: 100 })
    const semProduto = seedParaCadastro(JSON.parse(JSON.stringify(json)) as SeedJson)
    semProduto.produtos.delete(c.entrada.produtoId as number)
    expect(calcularItem(c.entrada, semProduto).total).toBeNull()
    const { orcamento, diferencas } = recalcular({ ...base(), itens: [c] }, semProduto)
    expect(orcamento.itens[0]).toEqual(c)
    expect(diferencas).toEqual([{ chave: c.chave, descricao: c.descricao, antes: c.calculado.total, depois: null }])
  })
})
