import type Database from 'better-sqlite3'

/** Cada item é uma migração; a posição + 1 é o `user_version` resultante. */
const MIGRACOES: string[] = [
  // v1: esquema completo
  `
  CREATE TABLE categoria (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL UNIQUE,
    icone TEXT NOT NULL DEFAULT '',
    ordem INTEGER NOT NULL DEFAULT 0,
    ativo INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE fornecedor (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE material (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    categoria TEXT NOT NULL,
    tipo TEXT NOT NULL,
    largura_cm REAL,
    altura_cm REAL,
    perda_pct REAL NOT NULL DEFAULT 0,
    lotes_json TEXT NOT NULL DEFAULT '[]',
    ativo INTEGER NOT NULL DEFAULT 1,
    estimado INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE material_preco (
    id INTEGER PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES material(id) ON DELETE RESTRICT,
    fornecedor_id INTEGER REFERENCES fornecedor(id) ON DELETE RESTRICT,
    custo_compra INTEGER NOT NULL,
    qtd_compra REAL NOT NULL DEFAULT 1,
    padrao INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX ix_material_preco_material ON material_preco(material_id);
  CREATE UNIQUE INDEX ux_material_preco_padrao ON material_preco(material_id) WHERE padrao = 1;
  CREATE TABLE material_historico (
    id INTEGER PRIMARY KEY,
    material_id INTEGER NOT NULL REFERENCES material(id) ON DELETE RESTRICT,
    data TEXT NOT NULL,
    custo_antigo REAL NOT NULL,
    custo_novo REAL NOT NULL,
    qtd REAL NOT NULL DEFAULT 1
  );
  CREATE INDEX ix_material_historico_material ON material_historico(material_id);
  CREATE TABLE acabamento (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    cobranca TEXT NOT NULL,
    custo INTEGER NOT NULL,
    sugestao_cada_cm REAL,
    ativo INTEGER NOT NULL DEFAULT 1,
    estimado INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE produto (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    categoria TEXT NOT NULL,
    origem TEXT NOT NULL,
    pede_medida INTEGER NOT NULL DEFAULT 0,
    largura_padrao_cm REAL,
    altura_padrao_cm REAL,
    mao_de_obra_pct REAL NOT NULL DEFAULT 0,
    faixas_json TEXT NOT NULL DEFAULT '[]',
    acabamentos_json TEXT NOT NULL DEFAULT '[]',
    entrada_pct REAL NOT NULL DEFAULT 50,
    prazo_dias INTEGER NOT NULL DEFAULT 0,
    tem_instalacao INTEGER NOT NULL DEFAULT 0,
    descricao_modelo TEXT NOT NULL DEFAULT '',
    ativo INTEGER NOT NULL DEFAULT 1,
    favorito INTEGER NOT NULL DEFAULT 0,
    estimado INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE produto_componente (
    id INTEGER PRIMARY KEY,
    produto_id INTEGER NOT NULL REFERENCES produto(id) ON DELETE CASCADE,
    material_id INTEGER NOT NULL REFERENCES material(id) ON DELETE RESTRICT,
    regra_json TEXT NOT NULL,
    arredondar_cm REAL,
    ordem INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX ix_produto_componente_produto ON produto_componente(produto_id);
  CREATE INDEX ix_produto_componente_material ON produto_componente(material_id);
  CREATE TABLE config (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );
  CREATE TABLE equipe (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1
  );
  `,
  // v2: clientes e orçamentos
  `
  CREATE TABLE cliente (
    id INTEGER PRIMARY KEY,
    nome TEXT NOT NULL,
    documento TEXT NOT NULL DEFAULT '',
    telefone TEXT NOT NULL DEFAULT '',
    rua TEXT NOT NULL DEFAULT '',
    numero TEXT NOT NULL DEFAULT '',
    bairro TEXT NOT NULL DEFAULT '',
    cidade TEXT NOT NULL DEFAULT '',
    atualizado_em TEXT NOT NULL
  );
  CREATE TABLE orcamento (
    id INTEGER PRIMARY KEY,
    os INTEGER NOT NULL UNIQUE,
    data TEXT NOT NULL,
    cliente_id INTEGER REFERENCES cliente(id),
    cliente_json TEXT NOT NULL,
    atendente TEXT NOT NULL,
    status TEXT NOT NULL,
    dados_json TEXT NOT NULL,
    total INTEGER NOT NULL,
    versao INTEGER NOT NULL,
    criado_em TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
  );
  CREATE INDEX ix_orcamento_data ON orcamento(data);
  `,
  // v3: condições do orçamento passam a 7 itens (só se ainda forem as 4 originais, sem edição do dono)
  `
  UPDATE config SET valor = '["Só trabalhamos após a confirmação do sinal estipulado na Ordem de Serviço.","Não fazemos devolução de valores em caso de cancelamento do pedido.","Orçamento válido por 30 dias corridos.","Limite de 4 alterações gratuitas na arte; acima disso, acréscimo de R$ 25,00 por alteração.","É de responsabilidade do cliente conferir atentamente nomes, medidas, cores, tamanhos e quantidades antes da aprovação.","Após a aprovação, alterações poderão gerar custos adicionais.","As cores podem apresentar pequenas variações entre a tela e o material impresso."]'
  WHERE chave = 'condicoes' AND valor = '["Só trabalhamos após a confirmação do sinal estipulado na Ordem de Serviço.","Não fazemos devolução de valores em caso de cancelamento do pedido.","Orçamento válido por 30 dias corridos.","Limite de 4 alterações gratuitas na arte; acima disso, acréscimo de R$ 25,00 por alteração."]';
  `,
  // v4: datas de status e último envio
  `
  ALTER TABLE orcamento ADD COLUMN ultimo_envio_em TEXT;
  ALTER TABLE orcamento ADD COLUMN aprovado_em TEXT;
  ALTER TABLE orcamento ADD COLUMN entregue_em TEXT;
  ALTER TABLE orcamento ADD COLUMN cancelado_em TEXT;
  CREATE INDEX ix_orcamento_status ON orcamento(status);
  `,
  // v5: bobina comprada de X em X cm (adesivo de recorte/jateado de metro em metro)
  `
  ALTER TABLE material ADD COLUMN compra_cada_cm REAL;
  `,
  // v6: ficha de camisetas (tabela própria: gravar pelo navegador não mexe na versão do orçamento)
  `
  CREATE TABLE ficha (
    orcamento_id INTEGER PRIMARY KEY REFERENCES orcamento(id) ON DELETE CASCADE,
    dados_json TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
  );
  `,
]
/** Aplica a migração v (→ v+1) sob lock de escrita; se outro processo já avançou o banco, não faz nada. */
export function aplicarMigracao(db: Database.Database, v: number): void {
  db.transaction(() => {
    const atual = db.pragma('user_version', { simple: true }) as number
    if (atual > v) return
    db.exec(MIGRACOES[v])
    db.pragma(`user_version = ${v + 1}`)
  }).immediate()
}

export function migrar(db: Database.Database): void {
  const atual = db.pragma('user_version', { simple: true }) as number
  for (let v = atual; v < MIGRACOES.length; v++) aplicarMigracao(db, v)
}

/** Versão do esquema que este programa entende (`user_version` final). */
export const VERSAO_ATUAL = MIGRACOES.length
