import type Database from 'better-sqlite3'
import type {
  Acabamento, Cadastro, Componente, Config, Faixa, Lote, Material, Produto,
} from '@shared/motor/tipos'
import { normalizarBusca } from '@shared/dinheiro'
import { dataAprovacao, dataLocal, podeMudarStatus, resumir, ROTULO_STATUS } from '@shared/orcamento'
import { noPeriodo } from '@shared/relatorios'
import type { DadosCaixa, DadosRelatorio, PedidoRelatorio, Periodo } from '@shared/relatorios'
import type { Cliente, ConfigOrcamento, ItemListaOrcamento, Orcamento, StatusOrcamento } from '@shared/orcamento'
import type { SeedCategoria, SeedEmpresa, SeedFornecedor, SeedJson } from '@shared/seed'
import type { FichaCamisetas } from '@shared/ficha'

export interface Categoria extends SeedCategoria { id: number; ativo: boolean }
export interface Fornecedor extends SeedFornecedor { ativo: boolean }
export interface PrecoMaterial {
  id?: number; materialId: number; fornecedorId: number | null
  custoCompra: number; qtdCompra: number; padrao: boolean
}
export interface HistoricoMaterial { data: string; custoAntigo: number; custoNovo: number }
export interface MembroEquipe { id: number; nome: string; ativo: boolean }

type Linha = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const CONFLITO = 'Este orçamento foi alterado em outro computador. Reabra para ver a versão atual.'
const LOGO_MAX_BYTES = 2 * 1024 * 1024
const b = (v: boolean): number => (v ? 1 : 0)

function lotesDe(l: Lote[]): Lote[] {
  return [...l].sort((x, y) => x.quantidade - y.quantidade)
}

/** Acesso ao SQLite. Toda gravação roda em `BEGIN IMMEDIATE`. */
export class Repositorio {
  constructor(private readonly db: Database.Database) {}

  private escrever<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
    const t = this.db.transaction(fn)
    return (...args: A) => t.immediate(...args)
  }

  // ---------- seed ----------
  semear(seed: SeedJson): void {
    this.escrever(() => {
      if ((this.db.prepare('SELECT COUNT(*) AS n FROM material').get() as { n: number }).n > 0) return
      for (const c of seed.categorias) {
        this.db.prepare('INSERT INTO categoria (nome, icone, ordem, ativo) VALUES (?,?,?,1)').run(c.nome, c.icone, c.ordem)
      }
      for (const f of seed.fornecedores) this.db.prepare('INSERT INTO fornecedor (id, nome, ativo) VALUES (?,?,1)').run(f.id, f.nome)
      for (const m of seed.materiais) this.gravarMaterial(m)
      const comPreco = new Set<number>()
      for (const p of seed.precosFornecedor) {
        comPreco.add(p.materialId)
        this.db.prepare('INSERT INTO material_preco (material_id, fornecedor_id, custo_compra, qtd_compra, padrao) VALUES (?,?,?,?,?)')
          .run(p.materialId, p.fornecedorId, p.custoCompra, p.qtdCompra, b(p.padrao))
      }
      for (const m of seed.materiais) {
        if (comPreco.has(m.id)) {
          const tem = this.db.prepare('SELECT 1 FROM material_preco WHERE material_id = ? AND padrao = 1').get(m.id)
          if (!tem) this.db.prepare('UPDATE material_preco SET padrao = 1 WHERE id = (SELECT MIN(id) FROM material_preco WHERE material_id = ?)').run(m.id)
        } else {
          this.db.prepare('INSERT INTO material_preco (material_id, fornecedor_id, custo_compra, qtd_compra, padrao) VALUES (?,NULL,?,?,1)')
            .run(m.id, m.custoCompra, m.qtdCompra)
        }
      }
      for (const a of seed.acabamentos) this.gravarAcabamento(a)
      for (const p of seed.produtos) this.gravarProduto(p)
      this.gravarConfig(seed.config)
      this.gravarChave('empresa', seed.empresa)
      this.gravarChave('condicoes', seed.condicoes)
      for (const nome of seed.equipe) this.db.prepare('INSERT INTO equipe (nome, ativo) VALUES (?,1)').run(nome)
    })()
  }

  // ---------- leitura ----------
  private materialDe(r: Linha): Material {
    return {
      id: r.id, nome: r.nome, categoria: r.categoria, tipo: r.tipo,
      custoCompra: r.custo_compra ?? 0, qtdCompra: r.qtd_compra ?? 1,
      larguraCm: r.largura_cm, alturaCm: r.altura_cm, perdaPct: r.perda_pct,
      lotes: JSON.parse(r.lotes_json) as Lote[], ativo: !!r.ativo, estimado: !!r.estimado,
      compraCadaCm: r.compra_cada_cm ?? null, fornecedorId: r.fornecedor_id ?? null,
    }
  }

  listarMateriais(): Material[] {
    const rows = this.db.prepare(
      `SELECT m.*, p.custo_compra, p.qtd_compra, p.fornecedor_id FROM material m
       LEFT JOIN material_preco p ON p.material_id = m.id AND p.padrao = 1 ORDER BY m.id`).all() as Linha[]
    return rows.map((r) => this.materialDe(r))
  }

  listarAcabamentos(): Acabamento[] {
    return (this.db.prepare('SELECT * FROM acabamento ORDER BY id').all() as Linha[]).map((r) => ({
      id: r.id, nome: r.nome, cobranca: r.cobranca, custo: r.custo, sugestaoCadaCm: r.sugestao_cada_cm,
      ativo: !!r.ativo, estimado: !!r.estimado,
    }))
  }

  listarProdutos(): Produto[] {
    const comps = new Map<number, Componente[]>()
    for (const c of this.db.prepare('SELECT * FROM produto_componente ORDER BY produto_id, ordem, id').all() as Linha[]) {
      const l = comps.get(c.produto_id) ?? []
      l.push({ materialId: c.material_id, regra: JSON.parse(c.regra_json), arredondarCm: c.arredondar_cm })
      comps.set(c.produto_id, l)
    }
    return (this.db.prepare('SELECT * FROM produto ORDER BY id').all() as Linha[]).map((r) => ({
      id: r.id, nome: r.nome, categoria: r.categoria, origem: r.origem, pedeMedida: !!r.pede_medida,
      larguraPadraoCm: r.largura_padrao_cm, alturaPadraoCm: r.altura_padrao_cm,
      componentes: comps.get(r.id) ?? [], acabamentos: JSON.parse(r.acabamentos_json) as number[],
      maoDeObraPct: r.mao_de_obra_pct, faixas: JSON.parse(r.faixas_json) as Faixa[],
      entradaPct: r.entrada_pct, prazoDias: r.prazo_dias, temInstalacao: !!r.tem_instalacao,
      descricaoModelo: r.descricao_modelo, ativo: !!r.ativo, favorito: !!r.favorito, estimado: !!r.estimado,
    }))
  }

  listarFornecedores(): Fornecedor[] {
    return (this.db.prepare('SELECT * FROM fornecedor ORDER BY id').all() as Linha[])
      .map((r) => ({ id: r.id, nome: r.nome, ativo: !!r.ativo }))
  }

  listarCategorias(): Categoria[] {
    return (this.db.prepare('SELECT * FROM categoria ORDER BY ordem, id').all() as Linha[])
      .map((r) => ({ id: r.id, nome: r.nome, icone: r.icone, ordem: r.ordem, ativo: !!r.ativo }))
  }

  listarEquipe(): MembroEquipe[] {
    return (this.db.prepare('SELECT * FROM equipe ORDER BY id').all() as Linha[])
      .map((r) => ({ id: r.id, nome: r.nome, ativo: !!r.ativo }))
  }

  listarPrecos(materialId: number): PrecoMaterial[] {
    return (this.db.prepare('SELECT * FROM material_preco WHERE material_id = ? ORDER BY id').all(materialId) as Linha[]).map((r) => ({
      id: r.id, materialId: r.material_id, fornecedorId: r.fornecedor_id,
      custoCompra: r.custo_compra, qtdCompra: r.qtd_compra, padrao: !!r.padrao,
    }))
  }

  /** Muda quando OUTRA conexão grava no arquivo (PRAGMA data_version). */
  versaoDados(): number {
    return this.db.pragma('data_version', { simple: true }) as number
  }

  carregarCadastro(): Cadastro {
    const porId = <T extends { id: number }>(l: T[]): Map<number, T> => new Map(l.map((x) => [x.id, x]))
    // Uma única leitura consistente (snapshot) das várias tabelas.
    return this.db.transaction((): Cadastro => ({
      materiais: porId(this.listarMateriais()), acabamentos: porId(this.listarAcabamentos()),
      produtos: porId(this.listarProdutos()), config: this.lerConfig(),
    })).deferred()
  }

  // ---------- material ----------
  private gravarMaterial(m: Material): number {
    const campos = [m.nome, m.categoria, m.tipo, m.larguraCm, m.alturaCm, m.perdaPct, JSON.stringify(m.lotes), b(m.ativo), b(m.estimado), m.compraCadaCm ?? null]
    if (m.id) {
      this.db.prepare(
        `INSERT INTO material (id, nome, categoria, tipo, largura_cm, altura_cm, perda_pct, lotes_json, ativo, estimado, compra_cada_cm)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, categoria=excluded.categoria, tipo=excluded.tipo,
           largura_cm=excluded.largura_cm, altura_cm=excluded.altura_cm, perda_pct=excluded.perda_pct,
           lotes_json=excluded.lotes_json, ativo=excluded.ativo, estimado=excluded.estimado,
           compra_cada_cm=excluded.compra_cada_cm`).run(m.id, ...campos)
      return m.id
    }
    const r = this.db.prepare(
      `INSERT INTO material (nome, categoria, tipo, largura_cm, altura_cm, perda_pct, lotes_json, ativo, estimado, compra_cada_cm)
       VALUES (?,?,?,?,?,?,?,?,?,?)`).run(...campos)
    return Number(r.lastInsertRowid)
  }

  private registrarHistorico(materialId: number, antigo: number, novo: number, qtd: number): void {
    this.db.prepare('INSERT INTO material_historico (material_id, data, custo_antigo, custo_novo, qtd) VALUES (?,?,?,?,?)')
      .run(materialId, new Date().toISOString(), antigo, novo, qtd)
  }

  /** Grava o material e o preço padrão; registra histórico se o custo mudou. */
  salvarMaterial(m: Material): number {
    return this.escrever((): number => {
      const antes = m.id
        ? (this.db.prepare(
          `SELECT m.lotes_json, p.id AS preco_id, p.custo_compra, p.qtd_compra FROM material m
           LEFT JOIN material_preco p ON p.material_id = m.id AND p.padrao = 1 WHERE m.id = ?`).get(m.id) as Linha | undefined)
        : undefined
      const id = this.gravarMaterial(m)
      if (antes?.preco_id) {
        this.db.prepare('UPDATE material_preco SET custo_compra = ?, qtd_compra = ? WHERE id = ?').run(m.custoCompra, m.qtdCompra, antes.preco_id)
      } else {
        this.db.prepare('INSERT INTO material_preco (material_id, fornecedor_id, custo_compra, qtd_compra, padrao) VALUES (?,NULL,?,?,1)')
          .run(id, m.custoCompra, m.qtdCompra)
      }
      if (antes) {
        const lotesAntes = lotesDe(JSON.parse(antes.lotes_json) as Lote[])
        const lotesDepois = lotesDe(m.lotes)
        const lotesMudaram = m.tipo === 'lote' && lotesDepois.length > 0 &&
          (lotesAntes.length !== lotesDepois.length || lotesDepois.some((l, i) => l.custo !== lotesAntes[i].custo))
        if (lotesMudaram) {
          this.registrarHistorico(id, lotesAntes[0]?.custo ?? lotesDepois[0].custo, lotesDepois[0].custo, lotesDepois[0].quantidade)
        } else if (antes.preco_id) {
          const u0 = antes.custo_compra / antes.qtd_compra
          const u1 = m.custoCompra / m.qtdCompra
          if (u0 !== u1) this.registrarHistorico(id, u0, u1, m.qtdCompra)
        }
      }
      return id
    })()
  }

  desativarMaterial(id: number): void {
    this.escrever(() => { this.db.prepare('UPDATE material SET ativo = 0 WHERE id = ?').run(id) })()
  }

  historicoMaterial(id: number): HistoricoMaterial[] {
    return (this.db.prepare('SELECT * FROM material_historico WHERE material_id = ? ORDER BY id').all(id) as Linha[])
      .map((r) => ({ data: r.data, custoAntigo: r.custo_antigo, custoNovo: r.custo_novo }))
  }

  usadoEm(materialId: number): { id: number; nome: string }[] {
    return this.db.prepare(
      `SELECT DISTINCT p.id, p.nome FROM produto p JOIN produto_componente c ON c.produto_id = p.id
       WHERE c.material_id = ? ORDER BY p.nome`).all(materialId) as { id: number; nome: string }[]
  }

  excluirMaterial(id: number): void {
    this.escrever(() => {
      const uso = this.usadoEm(id)
      if (uso.length > 0) throw new Error(`Material usado em: ${uso.map((u) => u.nome).join(', ')}`)
      this.db.prepare('DELETE FROM material_preco WHERE material_id = ?').run(id)
      this.db.prepare('DELETE FROM material_historico WHERE material_id = ?').run(id)
      this.db.prepare('DELETE FROM material WHERE id = ?').run(id)
    })()
  }

  // ---------- preços por fornecedor ----------
  salvarPreco(p: PrecoMaterial): number {
    return this.escrever((): number => {
      let id = p.id
      let jaPadrao = false
      if (id) {
        const antes = this.db.prepare('SELECT custo_compra, qtd_compra, padrao FROM material_preco WHERE id = ?').get(id) as Linha | undefined
        this.db.prepare('UPDATE material_preco SET fornecedor_id = ?, custo_compra = ?, qtd_compra = ? WHERE id = ?')
          .run(p.fornecedorId, p.custoCompra, p.qtdCompra, id)
        if (antes?.padrao) {
          jaPadrao = true
          const u0 = antes.custo_compra / antes.qtd_compra
          const u1 = p.custoCompra / p.qtdCompra
          if (u0 !== u1) this.registrarHistorico(p.materialId, u0, u1, p.qtdCompra)
        }
      } else {
        id = Number(this.db.prepare('INSERT INTO material_preco (material_id, fornecedor_id, custo_compra, qtd_compra, padrao) VALUES (?,?,?,?,0)')
          .run(p.materialId, p.fornecedorId, p.custoCompra, p.qtdCompra).lastInsertRowid)
      }
      if (p.padrao && !jaPadrao) this.tornarPadrao(id)
      return id
    })()
  }

  private tornarPadrao(precoId: number): void {
    const r = this.db.prepare('SELECT material_id FROM material_preco WHERE id = ?').get(precoId) as { material_id: number } | undefined
    if (!r) throw new Error('Preço não encontrado')
    const atual = this.db.prepare('SELECT custo_compra, qtd_compra FROM material_preco WHERE material_id = ? AND padrao = 1').get(r.material_id) as Linha | undefined
    this.db.prepare('UPDATE material_preco SET padrao = 0 WHERE material_id = ?').run(r.material_id)
    this.db.prepare('UPDATE material_preco SET padrao = 1 WHERE id = ?').run(precoId)
    const novo = this.db.prepare('SELECT custo_compra, qtd_compra FROM material_preco WHERE id = ?').get(precoId) as Linha
    if (atual) {
      const u0 = atual.custo_compra / atual.qtd_compra
      const u1 = novo.custo_compra / novo.qtd_compra
      if (u0 !== u1) this.registrarHistorico(r.material_id, u0, u1, novo.qtd_compra)
    }
  }

  definirPadrao(precoId: number): void {
    this.escrever(() => this.tornarPadrao(precoId))()
  }

  // ---------- reajuste ----------
  reajustarCategoria(categoria: string, pct: number): number {
    return this.escrever((): number => {
      const fator = 1 + pct / 100
      let n = 0
      const mats = this.db.prepare('SELECT id FROM material WHERE categoria = ? AND ativo = 1 ORDER BY id').all(categoria) as { id: number }[]
      const ms = this.listarMateriais().filter((m) => mats.some((x) => x.id === m.id))
      for (const m of ms) {
        const novoCusto = Math.round(m.custoCompra * fator)
        const lotes = m.lotes.map((l) => ({ ...l, custo: Math.round(l.custo * fator) }))
        const lotesMudaram = lotes.some((l, i) => l.custo !== m.lotes[i].custo)
        const custoMudou = novoCusto !== m.custoCompra
        if (!custoMudou && !lotesMudaram) continue
        if (custoMudou) {
          this.db.prepare('UPDATE material_preco SET custo_compra = ? WHERE material_id = ? AND padrao = 1').run(novoCusto, m.id)
        }
        if (lotesMudaram) this.db.prepare('UPDATE material SET lotes_json = ? WHERE id = ?').run(JSON.stringify(lotes), m.id)
        if (m.tipo === 'lote' && lotesMudaram) {
          const a = lotesDe(m.lotes)[0]; const d = lotesDe(lotes)[0]
          this.registrarHistorico(m.id, a.custo, d.custo, a.quantidade)
        } else {
          this.registrarHistorico(m.id, m.custoCompra / m.qtdCompra, novoCusto / m.qtdCompra, m.qtdCompra)
        }
        n++
      }
      return n
    })()
  }

  // ---------- acabamento ----------
  private gravarAcabamento(a: Acabamento): number {
    const campos = [a.nome, a.cobranca, a.custo, a.sugestaoCadaCm, b(a.ativo), b(a.estimado)]
    if (a.id) {
      this.db.prepare(
        `INSERT INTO acabamento (id, nome, cobranca, custo, sugestao_cada_cm, ativo, estimado) VALUES (?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, cobranca=excluded.cobranca, custo=excluded.custo,
           sugestao_cada_cm=excluded.sugestao_cada_cm, ativo=excluded.ativo, estimado=excluded.estimado`).run(a.id, ...campos)
      return a.id
    }
    return Number(this.db.prepare(
      'INSERT INTO acabamento (nome, cobranca, custo, sugestao_cada_cm, ativo, estimado) VALUES (?,?,?,?,?,?)').run(...campos).lastInsertRowid)
  }

  salvarAcabamento(a: Acabamento): number { return this.escrever(() => this.gravarAcabamento(a))() }

  desativarAcabamento(id: number): void {
    this.escrever(() => { this.db.prepare('UPDATE acabamento SET ativo = 0 WHERE id = ?').run(id) })()
  }

  // ---------- produto ----------
  private gravarProduto(p: Produto): number {
    const campos = [
      p.nome, p.categoria, p.origem, b(p.pedeMedida), p.larguraPadraoCm, p.alturaPadraoCm, p.maoDeObraPct,
      JSON.stringify(p.faixas), JSON.stringify(p.acabamentos), p.entradaPct, p.prazoDias, b(p.temInstalacao),
      p.descricaoModelo, b(p.ativo), b(p.favorito), b(p.estimado),
    ]
    let id = p.id
    if (id) {
      this.db.prepare(
        `INSERT INTO produto (id, nome, categoria, origem, pede_medida, largura_padrao_cm, altura_padrao_cm, mao_de_obra_pct,
           faixas_json, acabamentos_json, entrada_pct, prazo_dias, tem_instalacao, descricao_modelo, ativo, favorito, estimado)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, categoria=excluded.categoria, origem=excluded.origem,
           pede_medida=excluded.pede_medida, largura_padrao_cm=excluded.largura_padrao_cm, altura_padrao_cm=excluded.altura_padrao_cm,
           mao_de_obra_pct=excluded.mao_de_obra_pct, faixas_json=excluded.faixas_json, acabamentos_json=excluded.acabamentos_json,
           entrada_pct=excluded.entrada_pct, prazo_dias=excluded.prazo_dias, tem_instalacao=excluded.tem_instalacao,
           descricao_modelo=excluded.descricao_modelo, ativo=excluded.ativo, favorito=excluded.favorito, estimado=excluded.estimado`)
        .run(id, ...campos)
    } else {
      id = Number(this.db.prepare(
        `INSERT INTO produto (nome, categoria, origem, pede_medida, largura_padrao_cm, altura_padrao_cm, mao_de_obra_pct,
           faixas_json, acabamentos_json, entrada_pct, prazo_dias, tem_instalacao, descricao_modelo, ativo, favorito, estimado)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...campos).lastInsertRowid)
    }
    this.db.prepare('DELETE FROM produto_componente WHERE produto_id = ?').run(id)
    p.componentes.forEach((c, i) => {
      this.db.prepare('INSERT INTO produto_componente (produto_id, material_id, regra_json, arredondar_cm, ordem) VALUES (?,?,?,?,?)')
        .run(id, c.materialId, JSON.stringify(c.regra), c.arredondarCm, i)
    })
    return id
  }

  salvarProduto(p: Produto): number { return this.escrever(() => this.gravarProduto(p))() }

  desativarProduto(id: number): void {
    this.escrever(() => { this.db.prepare('UPDATE produto SET ativo = 0 WHERE id = ?').run(id) })()
  }

  alternarFavorito(produtoId: number): void {
    this.escrever(() => { this.db.prepare('UPDATE produto SET favorito = 1 - favorito WHERE id = ?').run(produtoId) })()
  }

  duplicarProduto(id: number): number {
    return this.escrever((): number => {
      const p = this.listarProdutos().find((x) => x.id === id)
      if (!p) throw new Error('Produto não encontrado')
      return this.gravarProduto({ ...p, id: 0, nome: `${p.nome} (cópia)`, favorito: false })
    })()
  }

  // ---------- fornecedor, categoria, equipe ----------
  salvarFornecedor(f: Fornecedor): number {
    return this.escrever((): number => {
      if (f.id) {
        this.db.prepare(
          `INSERT INTO fornecedor (id, nome, ativo) VALUES (?,?,?)
           ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, ativo=excluded.ativo`).run(f.id, f.nome, b(f.ativo))
        return f.id
      }
      return Number(this.db.prepare('INSERT INTO fornecedor (nome, ativo) VALUES (?,?)').run(f.nome, b(f.ativo)).lastInsertRowid)
    })()
  }

  desativarFornecedor(id: number): void {
    this.escrever(() => { this.db.prepare('UPDATE fornecedor SET ativo = 0 WHERE id = ?').run(id) })()
  }

  salvarCategoria(c: Categoria): number {
    return this.escrever((): number => {
      if (c.id) {
        const velha = this.db.prepare('SELECT nome FROM categoria WHERE id = ?').get(c.id) as { nome: string } | undefined
        if (velha && velha.nome !== c.nome) {
          this.db.prepare('UPDATE material SET categoria = ? WHERE categoria = ?').run(c.nome, velha.nome)
          this.db.prepare('UPDATE produto SET categoria = ? WHERE categoria = ?').run(c.nome, velha.nome)
        }
        this.db.prepare(
          `INSERT INTO categoria (id, nome, icone, ordem, ativo) VALUES (?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, icone=excluded.icone, ordem=excluded.ordem, ativo=excluded.ativo`)
          .run(c.id, c.nome, c.icone, c.ordem, b(c.ativo))
        return c.id
      }
      return Number(this.db.prepare('INSERT INTO categoria (nome, icone, ordem, ativo) VALUES (?,?,?,?)')
        .run(c.nome, c.icone, c.ordem, b(c.ativo)).lastInsertRowid)
    })()
  }

  desativarCategoria(id: number): void {
    this.escrever(() => { this.db.prepare('UPDATE categoria SET ativo = 0 WHERE id = ?').run(id) })()
  }

  salvarEquipe(e: MembroEquipe): number {
    return this.escrever((): number => {
      if (e.id) {
        this.db.prepare(
          `INSERT INTO equipe (id, nome, ativo) VALUES (?,?,?)
           ON CONFLICT(id) DO UPDATE SET nome=excluded.nome, ativo=excluded.ativo`).run(e.id, e.nome, b(e.ativo))
        return e.id
      }
      return Number(this.db.prepare('INSERT INTO equipe (nome, ativo) VALUES (?,?)').run(e.nome, b(e.ativo)).lastInsertRowid)
    })()
  }

  // ---------- config ----------
  private lerChave<T>(chave: string): T | undefined {
    const r = this.db.prepare('SELECT valor FROM config WHERE chave = ?').get(chave) as { valor: string } | undefined
    return r ? (JSON.parse(r.valor) as T) : undefined
  }

  private gravarChave(chave: string, valor: unknown): void {
    this.db.prepare(
      'INSERT INTO config (chave, valor) VALUES (?,?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor').run(chave, JSON.stringify(valor))
  }

  private gravarConfig(c: Config): void {
    this.gravarChave('valorMinimo', c.valorMinimo)
    this.gravarChave('passoArredondamento', c.passoArredondamento)
  }

  lerConfig(): Config {
    return {
      valorMinimo: this.lerChave<number>('valorMinimo') ?? 0,
      passoArredondamento: this.lerChave<number>('passoArredondamento') ?? 1,
    }
  }

  salvarConfig(c: Config): void { this.escrever(() => this.gravarConfig(c))() }

  /** Logo da empresa como data URL; null = usar a embutida. */
  lerLogo(): string | null { return this.lerChave<string>('logo') ?? null }

  /** Aceita só PNG/JPEG em data URL base64, até 2 MB (bytes decodificados); null volta à logo embutida. */
  salvarLogo(dataUrl: string | null): void {
    this.escrever(() => {
      if (dataUrl === null) { this.db.prepare("DELETE FROM config WHERE chave = 'logo'").run(); return }
      const m = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]*)(={0,2})$/.exec(dataUrl)
      if (!m) throw new Error('A logo precisa ser uma imagem PNG ou JPEG.')
      if (Math.floor(((m[1].length + m[2].length) * 3) / 4) - m[2].length > LOGO_MAX_BYTES) {
        throw new Error('A logo é grande demais. Use uma imagem de até 2 MB.')
      }
      this.gravarChave('logo', dataUrl)
    })()
  }

  lerEmpresa(): SeedEmpresa {
    return this.lerChave<SeedEmpresa>('empresa') ?? { nome: '', cnpj: '', whatsapp: '', email: '', endereco: '', pix: '', titularPix: '' }
  }

  salvarEmpresa(e: SeedEmpresa): void { this.escrever(() => this.gravarChave('empresa', e))() }

  lerCondicoes(): string[] { return this.lerChave<string[]>('condicoes') ?? [] }

  salvarCondicoes(c: string[]): void { this.escrever(() => this.gravarChave('condicoes', c))() }

  // ---------- clientes ----------
  private gravarCliente(c: Cliente): number {
    const agora = new Date().toISOString()
    const campos = [c.nome, c.documento, c.telefone, c.rua, c.numero, c.bairro, c.cidade, agora]
    if (c.id !== null) {
      const r = this.db.prepare(
        `UPDATE cliente SET nome=?, documento=?, telefone=?, rua=?, numero=?, bairro=?, cidade=?, atualizado_em=? WHERE id=?`).run(...campos, c.id)
      if (r.changes > 0) return c.id
    }
    return Number(this.db.prepare(
      `INSERT INTO cliente (nome, documento, telefone, rua, numero, bairro, cidade, atualizado_em) VALUES (?,?,?,?,?,?,?,?)`).run(...campos).lastInsertRowid)
  }

  salvarCliente(c: Cliente): number { return this.escrever(() => this.gravarCliente(c))() }

  private clienteDe(r: Linha): Cliente {
    return {
      id: r.id, nome: r.nome, documento: r.documento, telefone: r.telefone,
      rua: r.rua, numero: r.numero, bairro: r.bairro, cidade: r.cidade,
    }
  }

  private filtrarClientes(texto: string): Linha[] {
    const todos = this.db.prepare('SELECT * FROM cliente ORDER BY atualizado_em DESC, id DESC').all() as Linha[]
    const q = normalizarBusca(texto).trim()
    if (q === '') return todos
    const dig = q.replace(/\D/g, '')
    return todos.filter((r) =>
      normalizarBusca(r.nome).includes(q) ||
      (dig !== '' && (String(r.telefone).replace(/\D/g, '').includes(dig) || String(r.documento).replace(/\D/g, '').includes(dig))),
    )
  }

  buscarClientes(texto: string): Cliente[] {
    return this.filtrarClientes(texto).slice(0, 20).map((r) => this.clienteDe(r))
  }

  listarClientes(texto: string): (Cliente & { orcamentos: number })[] {
    const cont = new Map((this.db.prepare('SELECT cliente_id, COUNT(*) AS n FROM orcamento WHERE cliente_id IS NOT NULL GROUP BY cliente_id')
      .all() as { cliente_id: number; n: number }[]).map((r) => [r.cliente_id, r.n]))
    return this.filtrarClientes(texto)
      .map((r) => ({ c: { ...this.clienteDe(r), orcamentos: cont.get(r.id) ?? 0 }, chave: normalizarBusca(r.nome) }))
      .sort((x, y) => (x.chave < y.chave ? -1 : x.chave > y.chave ? 1 : (x.c.id as number) - (y.c.id as number)))
      .map((x) => x.c)
  }

  lerCliente(id: number): Cliente {
    const r = this.db.prepare('SELECT * FROM cliente WHERE id = ?').get(id) as Linha | undefined
    if (!r) throw new Error('Cliente não encontrado')
    return this.clienteDe(r)
  }

  orcamentosDoCliente(clienteId: number): ItemListaOrcamento[] {
    return this.listarOrcamentos().filter((o) => o.clienteId === clienteId)
  }

  clienteSemelhante(nome: string, ignorarId: number | null): Cliente | null {
    const norm = (t: string): string => normalizarBusca(t).trim().replace(/\s+/g, ' ')
    const q = norm(nome)
    if (q === '') return null
    const r = (this.db.prepare('SELECT * FROM cliente ORDER BY id').all() as Linha[])
      .find((x) => x.id !== ignorarId && norm(x.nome) === q)
    return r ? this.clienteDe(r) : null
  }

  // ---------- configuração do orçamento ----------
  lerConfigOrcamento(): ConfigOrcamento {
    const c = this.lerChave<ConfigOrcamento>('configOrcamento')
    if (!c) throw new Error('Configuração de orçamento não encontrada')
    return c
  }

  /** A numeração nunca volta: mantém o proximaOs gravado, a menos que o novo valor seja maior. */
  salvarConfigOrcamento(c: ConfigOrcamento): void {
    this.escrever(() => {
      const atual = this.lerChave<ConfigOrcamento>('configOrcamento')
      this.gravarChave('configOrcamento', { ...c, proximaOs: Math.max(c.proximaOs, atual?.proximaOs ?? 0) })
    })()
  }

  /** Grava a configuração inicial se faltar e completa chaves ausentes (bancos antigos); as existentes vencem. */
  garantirConfigOrcamento(inicial: ConfigOrcamento): void {
    this.escrever(() => {
      const atual = this.lerChave<ConfigOrcamento>('configOrcamento')
      if (atual === undefined) { this.gravarChave('configOrcamento', inicial); return }
      const completo = { ...inicial, ...atual }
      if (Object.keys(completo).length !== Object.keys(atual).length) this.gravarChave('configOrcamento', completo)
    })()
  }

  // ---------- orçamentos ----------
  salvarOrcamento(o: Orcamento): { id: number; os: number; versao: number; clienteId: number | null } {
    return this.escrever((): { id: number; os: number; versao: number; clienteId: number | null } => {
      const agora = new Date().toISOString()
      const cliente: Cliente = { ...o.cliente }
      if (cliente.nome.trim() === '') cliente.id = null
      else {
        // o cadastro só muda se os dados mudaram em relação ao snapshot já salvo neste orçamento
        let mudou = true
        const reg = cliente.id === null ? undefined : this.db.prepare('SELECT * FROM cliente WHERE id = ?').get(cliente.id) as Linha | undefined
        if (o.id === null && reg) {
          // orçamento novo com cliente já cadastrado: só atualiza se os dados diferem do cadastro atual
          const c = this.clienteDe(reg)
          mudou = (['nome', 'documento', 'telefone', 'rua', 'numero', 'bairro', 'cidade'] as const).some((k) => c[k] !== cliente[k])
        }
        if (o.id !== null) {
          const ant = this.db.prepare('SELECT cliente_json FROM orcamento WHERE id = ?').get(o.id) as { cliente_json: string } | undefined
          if (ant) {
            const a = JSON.parse(ant.cliente_json) as Cliente
            const campos = ['nome', 'documento', 'telefone', 'rua', 'numero', 'bairro', 'cidade'] as const
            mudou = a.id !== cliente.id || campos.some((k) => a[k] !== cliente[k])
          }
        }
        const existe = cliente.id !== null && !!this.db.prepare('SELECT 1 FROM cliente WHERE id = ?').get(cliente.id)
        cliente.id = mudou || !existe ? this.gravarCliente(cliente) : cliente.id
      }
      const config = this.lerConfig()
      const valorMinimo = o.valorMinimo ?? config.valorMinimo
      const dados = JSON.stringify({
        valorMinimo, itens: o.itens, desconto: o.desconto, aplicarMinimo: o.aplicarMinimo, entradaPct: o.entradaPct,
        prazo: o.prazo, validadeDias: o.validadeDias, pagamento: o.pagamento, observacoes: o.observacoes, anexo: o.anexo,
        marcaDagua: o.marcaDagua,
      })
      const total = resumir({ ...o, valorMinimo }, config).total
      const clienteJson = JSON.stringify(cliente)
      if (o.id === null) {
        const cfg = this.lerConfigOrcamento()
        const livre = (this.db.prepare('SELECT COALESCE(MAX(os), 0) + 1 AS n FROM orcamento').get() as { n: number }).n
        const os = Math.max(cfg.proximaOs, livre)
        this.gravarChave('configOrcamento', { ...cfg, proximaOs: os + 1 })
        const id = Number(this.db.prepare(
          `INSERT INTO orcamento (os, data, cliente_id, cliente_json, atendente, status, dados_json, total, versao, criado_em, atualizado_em)
           VALUES (?,?,?,?,?,?,?,?,1,?,?)`).run(os, o.data, cliente.id, clienteJson, o.atendente, o.status, dados, total, agora, agora).lastInsertRowid)
        return { id, os, versao: 1, clienteId: cliente.id }
      }
      const r = this.db.prepare(
        `UPDATE orcamento SET data=?, cliente_id=?, cliente_json=?, atendente=?, dados_json=?, total=?,
           versao=versao+1, atualizado_em=? WHERE id=? AND versao=?`)
        .run(o.data, cliente.id, clienteJson, o.atendente, dados, total, agora, o.id, o.versao)
      if (r.changes === 0) throw new Error(CONFLITO)
      const lin = this.db.prepare('SELECT os, versao FROM orcamento WHERE id = ?').get(o.id) as { os: number; versao: number }
      return { id: o.id, os: lin.os, versao: lin.versao, clienteId: cliente.id }
    })()
  }

  mudarStatus(id: number, para: StatusOrcamento, versao: number): { versao: number } {
    return this.escrever((): { versao: number } => {
      const r = this.db.prepare('SELECT status, dados_json FROM orcamento WHERE id = ?').get(id) as Linha | undefined
      if (!r) throw new Error('Orçamento não encontrado')
      const de = r.status as StatusOrcamento
      if (!podeMudarStatus(de, para)) throw new Error(`Não é possível passar de ${ROTULO_STATUS[de]} para ${ROTULO_STATUS[para]}.`)
      if (para === 'producao') {
        const itens = (JSON.parse(r.dados_json) as { itens?: { calculado?: { total: number | null } }[] }).itens ?? []
        if (!itens.some((i) => i.calculado?.total != null)) throw new Error('Adicione pelo menos um item com preço antes de aprovar.')
      }
      const agora = new Date().toISOString()
      const datas =
        para === 'aguardando' ? 'aprovado_em = NULL, cancelado_em = NULL'
          : para === 'producao' ? 'aprovado_em = @agora'
            : para === 'entregue' ? 'entregue_em = @agora' : 'cancelado_em = @agora'
      const c = this.db.prepare(
        `UPDATE orcamento SET status = @para, versao = versao + 1, atualizado_em = @agora, ${datas} WHERE id = @id AND versao = @versao`)
        .run({ para, agora, id, versao })
      if (c.changes === 0) throw new Error(CONFLITO)
      return { versao: versao + 1 }
    })()
  }

  registrarEnvio(id: number): void {
    this.escrever(() => {
      this.db.prepare('UPDATE orcamento SET ultimo_envio_em = ? WHERE id = ?').run(new Date().toISOString(), id)
    })()
  }

  lerOrcamento(id: number): Orcamento {
    const r = this.db.prepare('SELECT * FROM orcamento WHERE id = ?').get(id) as Linha | undefined
    if (!r) throw new Error('Orçamento não encontrado')
    const d = JSON.parse(r.dados_json) as Omit<Orcamento, 'id' | 'os' | 'data' | 'cliente' | 'atendente' | 'status' | 'versao'>
    return {
      id: r.id, os: r.os, data: r.data, cliente: JSON.parse(r.cliente_json) as Cliente, atendente: r.atendente,
      status: r.status, versao: r.versao,
      aprovadoEm: r.aprovado_em ?? null, entregueEm: r.entregue_em ?? null,
      canceladoEm: r.cancelado_em ?? null, ultimoEnvio: r.ultimo_envio_em ?? null,
      ...(d.valorMinimo === undefined ? {} : { valorMinimo: d.valorMinimo }),
      ...(d.marcaDagua ? { marcaDagua: true } : {}),
      itens: d.itens, desconto: d.desconto, aplicarMinimo: d.aplicarMinimo, entradaPct: d.entradaPct,
      prazo: d.prazo, validadeDias: d.validadeDias, pagamento: d.pagamento, observacoes: d.observacoes, anexo: d.anexo,
    }
  }

  listarOrcamentos(): ItemListaOrcamento[] {
    const linhas = this.db.prepare(
      'SELECT id, os, data, cliente_id, cliente_json, atendente, status, total, dados_json, ultimo_envio_em, aprovado_em, entregue_em FROM orcamento ORDER BY id DESC',
    ).all() as Linha[]
    const validadePadrao = this.lerConfigOrcamento().validadeDias
    return linhas.map((r) => {
      const cliente = JSON.parse(r.cliente_json) as Cliente
      const dados = JSON.parse(r.dados_json) as { itens?: { descricao: string }[]; validadeDias?: number }
      const itens = dados.itens ?? []
      const resto = itens.length - 1
      const resumoItens = itens.length === 0 ? '' : resto <= 0 ? itens[0].descricao : `${itens[0].descricao} + ${resto} ${resto === 1 ? 'item' : 'itens'}`
      return {
        id: r.id, os: r.os, data: r.data, clienteId: r.cliente_id ?? null, clienteNome: cliente.nome, telefone: cliente.telefone ?? '',
        atendente: r.atendente, status: r.status, total: r.total, resumoItens,
        ultimoEnvio: r.ultimo_envio_em ?? null, aprovadoEm: r.aprovado_em ?? null, entregueEm: r.entregue_em ?? null,
        validadeDias: dados.validadeDias ?? validadePadrao,
      }
    })
  }

  /** Dados brutos do relatório: pedidos aprovados no período (producao/entregue) e orçamentos criados nele. */
  dadosRelatorio(p: Periodo): DadosRelatorio {
    return this.db.transaction((): DadosRelatorio => {
      const aprovados = this.pedidosAprovados()
        .filter((x) => noPeriodo(dataAprovacao({ aprovadoEm: x.aprovadoEm, entregueEm: x.entregueEm, data: x.orcamento.data }), p))
      const orcados = (this.db.prepare('SELECT atendente, data, total, status FROM orcamento ORDER BY id').all() as Linha[])
        .filter((r) => noPeriodo(dataLocal(r.data), p))
        .map((r) => ({ atendente: r.atendente as string, data: r.data as string, total: r.total as number, status: r.status as StatusOrcamento }))
      const fornecedorDoMaterial: Record<number, string> = {}
      for (const r of this.db.prepare(
        `SELECT pr.material_id, f.nome FROM material_preco pr JOIN fornecedor f ON f.id = pr.fornecedor_id
         WHERE pr.padrao = 1 ORDER BY pr.id`).all() as { material_id: number; nome: string }[]) fornecedorDoMaterial[r.material_id] = r.nome
      return { periodo: p, aprovados, orcados, fornecedorDoMaterial, config: this.lerConfig() }
    }).deferred()
  }

  /** Dados do caixa: todos os pedidos aprovados (producao/entregue) de qualquer data; montarCaixa filtra pelas datas. */
  dadosCaixa(p: Periodo): DadosCaixa {
    return this.db.transaction((): DadosCaixa => ({ periodo: p, pedidos: this.pedidosAprovados(), config: this.lerConfig() })).deferred()
  }

  // shortcut: lê todas as OS do banco a cada relatório; se ficar lento com milhares de pedidos, filtrar as datas no SQL.
  private pedidosAprovados(): PedidoRelatorio[] {
    const categorias = new Map(this.listarProdutos().map((x) => [x.id, x.categoria]))
    const ids = this.db.prepare("SELECT id FROM orcamento WHERE status IN ('producao','entregue') ORDER BY id").all() as { id: number }[]
    return ids.map(({ id }) => this.lerOrcamento(id)).map((o) => ({
      orcamento: o, aprovadoEm: o.aprovadoEm ?? null, entregueEm: o.entregueEm ?? null,
      categoriaDoItem: o.itens.map((it) => (it.entrada.produtoId === null ? null : categorias.get(it.entrada.produtoId) ?? null)),
    }))
  }

  // ---------- ficha de camisetas ----------

  /** Ficha do orçamento; null se ainda não houver. */
  lerFicha(orcamentoId: number): FichaCamisetas | null {
    const r = this.db.prepare('SELECT dados_json FROM ficha WHERE orcamento_id = ?').get(orcamentoId) as Linha | undefined
    return r ? JSON.parse(r.dados_json) as FichaCamisetas : null
  }

  salvarFicha(orcamentoId: number, ficha: FichaCamisetas): void {
    this.escrever(() => {
      this.db.prepare(
        `INSERT INTO ficha (orcamento_id, dados_json, atualizado_em) VALUES (?, ?, ?)
         ON CONFLICT(orcamento_id) DO UPDATE SET dados_json = excluded.dados_json, atualizado_em = excluded.atualizado_em`,
      ).run(orcamentoId, JSON.stringify(ficha), new Date().toISOString())
    })()
  }

  duplicarOrcamento(id: number): number {
    return this.escrever((): number => {
      const o = this.lerOrcamento(id)
      const h = new Date()
      const dois = (n: number): string => String(n).padStart(2, '0')
      const hoje = `${h.getFullYear()}-${dois(h.getMonth() + 1)}-${dois(h.getDate())}`
      const itens = o.itens.map((i) => ({ ...i, chave: crypto.randomUUID() }))
      // a cópia leva os dados atuais do cadastro, nunca o snapshot antigo
      const linha = o.cliente.id === null ? undefined : this.db.prepare('SELECT * FROM cliente WHERE id = ?').get(o.cliente.id) as Linha | undefined
      const cliente = linha ? this.clienteDe(linha) : o.cliente
      return this.salvarOrcamento({ ...o, cliente, id: null, os: null, data: hoje, status: 'aguardando', versao: 0, itens }).id
    })()
  }
}
