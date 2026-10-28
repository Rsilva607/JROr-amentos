import { readFileSync } from 'fs'
import { resolve } from 'path'
import { calcularItem } from '../../src/shared/motor/item'
import type { ItemEntrada } from '../../src/shared/motor/item'
import { seedParaCadastro } from '../../src/shared/seed'
import type { SeedJson } from '../../src/shared/seed'
import { itemDoCalculo, orcamentoVazio } from '../../src/shared/orcamento'
import type { ItemOrcamento, Orcamento } from '../../src/shared/orcamento'
import { periodoDoMes } from '../../src/shared/relatorios'
import type { DadosRelatorio, PedidoRelatorio } from '../../src/shared/relatorios'

export const seed = JSON.parse(readFileSync(resolve(__dirname, '../../seed/cadastro-inicial.json'), 'utf-8')) as SeedJson
const cad = seedParaCadastro(seed)
const vazio: ItemEntrada = {
  produtoId: null, quantidade: 1, larguraCm: null, alturaCm: null, loteQtd: null, acabamentos: [], instalacao: 0, arte: 0,
  maoDeObraPct: null, precoAlvo: null, precoManual: null, cobrarChapaInteira: false, descricaoLivre: null,
}
function item(nome: string, e: Partial<ItemEntrada>): ItemOrcamento {
  const p = [...cad.produtos.values()].find((x) => x.nome === nome)!
  const entrada = { ...vazio, produtoId: p.id, ...e }
  return itemDoCalculo(entrada, calcularItem(entrada, cad), p)
}
const cliente = (nome: string) => ({ id: null, nome, documento: '', telefone: '67 99999-0000', rua: '', numero: '', bairro: '', cidade: '' })
function pedido(p: Partial<Orcamento>, itens: ItemOrcamento[], extra: Partial<PedidoRelatorio> = {}): PedidoRelatorio {
  const orcamento: Orcamento = { ...orcamentoVazio(seed.configOrcamento, 'Josevaldo', '2026-10-05'), status: 'producao', itens, ...p }
  return { orcamento, aprovadoEm: '2026-10-10T14:00:00', entregueEm: null, categoriaDoItem: itens.map(() => null), ...extra }
}

/** Três pedidos aprovados em outubro/2026 (dois em produção e um entregue), com banner, camisetas e cartões. */
export function dadosOutubro(): DadosRelatorio {
  const banner = item('Banner', { larguraCm: 200, alturaCm: 100, acabamentos: [{ acabamentoId: 1, quantidade: null }], instalacao: 3000, arte: 2000 })
  const camisetas = item('Camiseta sublimação manga curta', { quantidade: 38 })
  const cartoes = item('Cartão 4x0', { quantidade: 1000, loteQtd: 1000 })
  const aprovados = [
    pedido({ id: 1, os: 901, cliente: cliente('Erika Vilhalva') }, [banner, camisetas], { categoriaDoItem: ['Banners', 'Camisetas'] }),
    pedido({ id: 2, os: 902, cliente: cliente('Bruno Mendes'), atendente: 'Rafael' }, [cartoes], { aprovadoEm: '2026-10-12T09:00:00', categoriaDoItem: ['Cartões'] }),
    pedido({ id: 3, os: 903, cliente: cliente('Erika Vilhalva'), status: 'entregue' }, [cartoes], { aprovadoEm: '2026-10-15T09:00:00', entregueEm: '2026-10-20T09:00:00', categoriaDoItem: ['Cartões'] }),
  ]
  const orcados = [
    { atendente: 'Josevaldo', data: '2026-10-05T10:00:00', total: 10000, status: 'producao' as const },
    { atendente: 'Rafael', data: '2026-10-06T10:00:00', total: 5000, status: 'producao' as const },
    { atendente: 'Rafael', data: '2026-10-07T10:00:00', total: 7000, status: 'aguardando' as const },
    { atendente: 'Josevaldo', data: '2026-10-08T10:00:00', total: 9000, status: 'entregue' as const },
  ]
  return { periodo: periodoDoMes(2026, 10), aprovados, orcados, fornecedorDoMaterial: {}, config: cad.config }
}
