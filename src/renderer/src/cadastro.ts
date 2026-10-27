import type { ItemCalculado, ItemEntrada } from '@shared/motor/item'
import type { Acabamento, Cadastro, Config, Material, Produto } from '@shared/motor/tipos'

/** Cadastro em memória para o motor; `substituir` entra no lugar do produto de mesmo id (ou se soma a eles). */
export function montarCadastro(
  materiais: Material[], acabamentos: Acabamento[], produtos: Produto[], config: Config, substituir?: Produto,
): Cadastro {
  const prods = new Map(produtos.map((p) => [p.id, p] as [number, Produto]))
  if (substituir) prods.set(substituir.id, substituir)
  return {
    materiais: new Map(materiais.map((m) => [m.id, m])),
    acabamentos: new Map(acabamentos.map((a) => [a.id, a])),
    produtos: prods,
    config,
  }
}

/** Resultado "em branco" (erro no cálculo ou nada para mostrar). */
export function itemVazio(avisos: string[] = []): ItemCalculado {
  return {
    linhas: [], material: 0, maoDeObraPct: 0, maoDeObra: 0, instalacao: 0, arte: 0, precoCalculado: null, total: null, unitario: null,
    ajustadoManualmente: false, descricao: '', encaixe: null, avisos, sugestaoQtd: null,
  }
}

/** Entrada inicial de um produto: quantidade 1 e a medida padrão já preenchida. O lote é escolhido pelo formulário. */
export function entradaInicial(p: Produto): ItemEntrada {
  const lote = p.componentes.some((c) => c.regra.tipo === 'lote')
  return {
    produtoId: p.id, quantidade: lote ? null : 1,
    larguraCm: p.pedeMedida ? p.larguraPadraoCm : null, alturaCm: p.pedeMedida ? p.alturaPadraoCm : null, loteQtd: null,
    acabamentos: [], instalacao: 0, arte: 0, maoDeObraPct: null, precoAlvo: null, precoManual: null,
    cobrarChapaInteira: false, descricaoLivre: null,
  }
}
