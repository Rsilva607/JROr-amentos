import { formatarNumero, formatarReais } from '@shared/dinheiro'
import type { CobrancaAcabamento, RegraQtd } from '@shared/motor/tipos'
import { custoBase, descreverCusto, NOMES_TIPO } from '../renderer/src/custo'
import type { Repositorio } from './db/repositorio'

/**
 * Cadastros e configurações só para consultar no celular (o dono quis assim: alterar continua no PC).
 * Os textos de custo são os mesmos da tela do PC (renderer/src/custo.ts).
 */
const COBRANCA: Record<CobrancaAcabamento, string> = {
  unidade: 'Por unidade', metro_largura: 'Por metro de largura', metro_contorno: 'Por metro de contorno', fixo: 'Valor fixo', folha: 'Por folha',
}
const num = (n: number): string => formatarNumero(Math.round(n * 1000) / 1000, 3).replace(/,?0+$/, '')

function regra(r: RegraQtd): string {
  switch (r.tipo) {
    case 'fixa': return `${num(r.qtd)} por peça`
    case 'area': return `Área (largura × altura) · ${r.faces} ${r.faces === 1 ? 'face' : 'faces'}${r.sobraCm > 0 ? ` · sobra ${num(r.sobraCm)} cm` : ''}`
    case 'perimetro': return `Contorno · ${r.faces} ${r.faces === 1 ? 'face' : 'faces'}`
    case 'estrutura': return `Estrutura com travessas a cada ${num(r.travessaCadaCm)} cm`
    case 'encaixe': return `Encaixe · margem ${num(r.margemCm)} cm · espaço ${num(r.espacoCm)} cm · sangria ${num(r.sangriaCm)} cm`
    case 'folhas': return 'Por folha usada'
    case 'lote': return 'Lote escolhido'
  }
}

export function rotaConsulta(repo: Repositorio, caminho: string): unknown {
  let m: RegExpExecArray | null
  if (caminho === '/api/app/cadastros') {
    const materiais = repo.listarMateriais()
    const fornecedores = repo.listarFornecedores()
    const nomeForn = (id: number | null | undefined): string => fornecedores.find((f) => f.id === id)?.nome ?? ''
    const icones = new Map(repo.listarCategorias().map((c) => [c.nome, c.icone]))
    const porNome = <T extends { nome: string }>(a: T, b: T): number => a.nome.localeCompare(b.nome, 'pt-BR')
    return {
      produtos: repo.listarProdutos().sort(porNome).map((p) => ({
        id: p.id, nome: p.nome, categoria: p.categoria, icone: icones.get(p.categoria) ?? '', ativo: p.ativo, favorito: p.favorito,
        origem: p.origem === 'propria' ? 'Própria' : 'Terceirizado', custo: custoBase(p, materiais),
      })),
      materiais: materiais.sort(porNome).map((x) => ({
        id: x.id, nome: x.nome, tipo: NOMES_TIPO[x.tipo], fornecedor: nomeForn(x.fornecedorId), custo: descreverCusto(x) ?? '—', ativo: x.ativo, estimado: x.estimado,
      })),
      acabamentos: repo.listarAcabamentos().sort(porNome).map((a) => ({ nome: a.nome, cobranca: COBRANCA[a.cobranca], custo: formatarReais(a.custo), ativo: a.ativo })),
      categorias: repo.listarCategorias().map((c) => ({ nome: c.nome, icone: c.icone, ativo: c.ativo })),
      fornecedores: fornecedores.sort(porNome).map((f) => ({ nome: f.nome, ativo: f.ativo })),
    }
  }

  if ((m = /^\/api\/app\/cadastro\/produto\/(\d+)$/.exec(caminho))) {
    const p = repo.listarProdutos().find((x) => x.id === Number(m![1]))
    if (!p) throw new Error('Produto não encontrado')
    const materiais = repo.listarMateriais()
    const acabs = repo.listarAcabamentos()
    const faixas = [...p.faixas].sort((a, b) => (a.ateQtd ?? Infinity) - (b.ateQtd ?? Infinity))
    return {
      nome: p.nome, categoria: p.categoria, origem: p.origem === 'propria' ? 'Produção própria' : 'Terceirizado', ativo: p.ativo,
      medida: p.pedeMedida ? (p.larguraPadraoCm && p.alturaPadraoCm ? `pede medida · padrão ${num(p.larguraPadraoCm)}×${num(p.alturaPadraoCm)} cm` : 'pede medida') : 'não pede medida',
      maoDeObra: `${num(p.maoDeObraPct)}%`,
      faixas: faixas.map((f) => ({ ate: f.ateQtd === null ? 'acima disso' : `até ${num(f.ateQtd)} un.`, pct: `${num(f.maoDeObraPct)}%` })),
      componentes: p.componentes.map((c) => {
        const mat = materiais.find((x) => x.id === c.materialId)
        return { material: mat?.nome ?? 'material apagado', custo: mat ? descreverCusto(mat) ?? '' : '', regra: regra(c.regra) }
      }),
      acabamentos: p.acabamentos.map((id) => acabs.find((a) => a.id === id)?.nome).filter((n): n is string => !!n),
      entrada: `${num(p.entradaPct)}%`, prazo: `${p.prazoDias} ${p.prazoDias === 1 ? 'dia útil' : 'dias úteis'}`, instalacao: p.temInstalacao,
      descricao: p.descricaoModelo,
    }
  }

  if ((m = /^\/api\/app\/cadastro\/material\/(\d+)$/.exec(caminho))) {
    const id = Number(m[1])
    const x = repo.listarMateriais().find((y) => y.id === id)
    if (!x) throw new Error('Material não encontrado')
    const fornecedores = repo.listarFornecedores()
    const medida = x.tipo === 'bobina' && x.larguraCm ? `largura útil ${num(x.larguraCm)} cm`
      : (x.tipo === 'chapa' || x.tipo === 'folha') && x.larguraCm && x.alturaCm ? `${num(x.larguraCm)}×${num(x.alturaCm)} cm`
        : x.tipo === 'barra' && x.larguraCm ? `${num(x.larguraCm)} cm de comprimento` : null
    return {
      nome: x.nome, categoria: x.categoria, tipo: NOMES_TIPO[x.tipo], custo: descreverCusto(x) ?? '—', medida, perda: x.perdaPct > 0 ? `${num(x.perdaPct)}%` : null,
      ativo: x.ativo, estimado: x.estimado,
      lotes: x.lotes.map((l) => ({ qtd: `${num(l.quantidade)} un.`, custo: formatarReais(l.custo), prazo: `${l.prazoDias} dias`, maoDeObra: l.maoDeObraPct === null ? null : `${num(l.maoDeObraPct)}%` })),
      precos: repo.listarPrecos(id).map((p) => ({
        fornecedor: fornecedores.find((f) => f.id === p.fornecedorId)?.nome ?? 'Sem fornecedor', padrao: p.padrao,
        custo: descreverCusto({ ...x, custoCompra: p.custoCompra, qtdCompra: p.qtdCompra }) ?? '—',
      })),
    }
  }

  if (caminho === '/api/app/configuracoes') {
    const cfg = repo.lerConfig()
    const co = repo.lerConfigOrcamento()
    const e = repo.lerEmpresa()
    return {
      empresa: { nome: e.nome, cnpj: e.cnpj, whatsapp: e.whatsapp, email: e.email, endereco: e.endereco, pix: e.pix },
      valorMinimo: formatarReais(cfg.valorMinimo), arredondamento: formatarReais(cfg.passoArredondamento),
      validadeDias: co.validadeDias, diasParado: co.diasParado, proximaOs: co.proximaOs, formas: co.formasPagamento, modeloPrazo: co.modeloPrazo,
      mensagemWhatsapp: co.mensagemWhatsapp, mensagemRetorno: co.mensagemRetorno,
      equipe: repo.listarEquipe().map((m) => ({ nome: m.nome, ativo: m.ativo })),
    }
  }
  return undefined
}
