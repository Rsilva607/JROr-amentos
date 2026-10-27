# Etapa 1 — Motor de cálculo e cadastros: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Objetivo:** app Electron que abre, guarda materiais, acabamentos e produtos (receitas) num banco SQLite e calcula o preço de qualquer produto ao vivo, com encaixe desenhado. Os orçamentos-gabarito 1–4 e 6–11 passam como testes automáticos.

**Arquitetura:** o motor de cálculo é TypeScript puro em `src/shared/motor` (sem banco nem tela) e recebe um `Cadastro` em memória. O processo main do Electron dono do SQLite (`better-sqlite3`) carrega o `Cadastro` e expõe o CRUD via IPC. O renderer React mostra as telas de cadastro e um **Simulador de preço** (o formulário de item que a Etapa 2 vai reutilizar na janela "Adicionar produto").

**Stack:** Electron + electron-vite + React 18 + TypeScript, better-sqlite3, Vitest, @testing-library/react.

**Spec:** `docs/especificacao-sistema-orcamento.md` (leia junto; ela manda em caso de conflito) e `prompt-sistema-orcamento-jr.md`.

**Fora desta etapa** (planos seguintes): orçamento/PDF/WhatsApp (Etapa 2), clientes/status/alertas (3), PDF interno/relatórios/backup/escolha do local do banco/instalador (4).

## Restrições globais

- Toda a interface em **pt-BR**. Valores `R$ 1.234,56`, datas `dd/mm/aaaa`.
- **Dinheiro em centavos inteiros** no banco e nas interfaces (`Centavos = number`). Custos unitários derivados (ex.: R$ 7,85 ÷ 9 folhas) ficam fracionários durante a conta. Só o total de cada item é arredondado (`Math.round`) e depois passa pelo arredondamento de preço da config.
- **Nenhum preço, material, medida ou regra no código.** Valores iniciais só em `seed/cadastro-inicial.json`, inserido uma única vez num banco vazio. Os testes de gabarito leem esse mesmo arquivo.
- Cada custo existe num lugar só: os produtos referenciam `materialId`/`acabamentoId` e nunca copiam valores (spec 4.8.1).
- Visual estilo **B "Preto sóbrio"**: fundo `#ffffff`, superfícies `#f1f2f4`, borda `#e6e8ec`, texto `#0b0f19`, texto secundário `#4a5160`; cores do logo só em detalhes: ciano `#05ace6`, magenta `#ff0a8c`, amarelo `#ffe900`, preto `#0b0f19`. Fonte `Inter, "Segoe UI", sans-serif`. Nada de vermelho saturado nem caixas pesadas.
- Esta máquina **não tem Python**: o `better-sqlite3` precisa vir de binário pré-compilado. Os testes rodam **dentro do Node do Electron** (`ELECTRON_RUN_AS_NODE=1`), para usar o mesmo binário do app.
- Busca sem diferenciar acentos nem maiúsculas.

## Foco de revisão

1. **Medida digitada pela metade** (campo vazio, `0`, `"1,"`, letras) durante o cálculo ao vivo → nada quebra, o preço mostra "—" e aparece um aviso. *Teste na Tarefa 5.*
2. **Número em formato brasileiro** (`"1,5"`, `"1.234,56"`, `"R$ 60"`) → interpretado corretamente; `"abc"` → `null`. *Teste na Tarefa 2.*
3. **Peça maior que a bobina/chapa/folha** → aviso claro e custo definido (nunca `NaN`/`Infinity`). *Teste na Tarefa 3.*
4. **Material desativado ainda usado numa receita** → o cálculo avisa "material inativo: X" e continua com o último custo; excluir material em uso é bloqueado. *Testes nas Tarefas 5 e 8.*
5. **Busca com acento** (`"cartao"` acha "Cartão", `"LONA"` acha "Lona fosca") → encontra. *Teste na Tarefa 2.*

---

## Mapa de arquivos

```
package.json, electron.vite.config.ts, tsconfig*.json, vitest.config.ts, .gitignore
seed/cadastro-inicial.json            dados iniciais (único lugar com números)
src/shared/dinheiro.ts                formatar/parse R$, arredondar preço, normalizarBusca
src/shared/motor/tipos.ts             tipos do cadastro e do cálculo
src/shared/motor/encaixe.ts           aproveitamento bobina/chapa/folha
src/shared/motor/componentes.ts       quantidade e custo de cada componente da receita
src/shared/motor/item.ts              calcularItem
src/shared/motor/orcamento.ts         calcularTotais
src/shared/seed.ts                    seedParaCadastro(json) -> Cadastro
src/main/index.ts                     janela, registra IPC
src/main/db/abrir.ts                  abrirBanco(caminho) com pragmas + migrações
src/main/db/migracoes.ts              esquema (user_version)
src/main/db/repositorio.ts            CRUD, histórico, reajuste, duplicar, carregarCadastro
src/main/ipc.ts                       canais IPC -> repositório
src/preload/index.ts                  window.api tipado
src/renderer/src/estilo/tokens.css    tokens do estilo B
src/renderer/src/App.tsx              shell + navegação
src/renderer/src/telas/{Materiais,Acabamentos,Fornecedores,Categorias,Produtos,ProdutoEditor,Simulador}.tsx
src/renderer/src/componentes/{CampoReais,CampoMedida,EncaixeSvg,FormularioItem,DetalheCusto}.tsx
tests/...                             um arquivo por módulo + tests/gabaritos.test.ts
```

---

### Tarefa 1: Projeto, testes rodando no Electron, SQLite funcionando

**Arquivos:** criar a estrutura do electron-vite (template `react-ts`) na raiz da pasta do projeto, `vitest.config.ts`, `.gitignore`, `tests/fumaca.test.ts`.

**Interfaces:** produz `npm run dev`, `npm test` e o alias `@shared` → `src/shared` (no electron-vite e no vitest).

- [ ] **Passo 1:** `git init`. `.gitignore` com `node_modules/`, `out/`, `dist/`, `.superpowers/`, `*.db`. Configurar a identidade git **local** do repositório com o nome e e-mail que o dono informar.
- [ ] **Passo 2:** criar o app com o template react-ts do electron-vite na raiz (sem apagar `docs/`, `Logo JR.png`, `prompt-...md` nem os prints). Instalar `better-sqlite3`, `@types/better-sqlite3`, `vitest`, `@testing-library/react`, `jsdom`, `cross-env` e `@electron/rebuild`. Adicionar o script `"postinstall": "electron-rebuild -f -w better-sqlite3"`.
- [ ] **Passo 3:** script `"test": "cross-env ELECTRON_RUN_AS_NODE=1 electron node_modules/vitest/vitest.mjs run"`. Escrever `tests/fumaca.test.ts`:

```ts
import Database from 'better-sqlite3'
test('sqlite abre em memória no Node do Electron', () => {
  const db = new Database(':memory:')
  expect(db.prepare('select 1+1 as n').get()).toEqual({ n: 2 })
})
```

- [ ] **Passo 4:** `npm test` → PASS. Se o rebuild tentar compilar (pedir Python), o caminho com `ç`/espaço ou a versão do Electron está sem binário pré-compilado. Escolha uma versão do Electron que o `better-sqlite3` instalado suporte com prebuild. Não instale Python.
- [ ] **Passo 5:** `npm run dev` abre uma janela. Commit `chore: projeto electron-vite + sqlite + vitest`.

---

### Tarefa 2: Dinheiro, números pt-BR e busca

**Arquivos:** `src/shared/dinheiro.ts`, `tests/dinheiro.test.ts`

**Interfaces — produz:**
- `formatarReais(c: Centavos): string` → `"R$ 1.234,56"`
- `formatarNumero(n: number, casas = 2): string` → `"1.234,56"`
- `lerNumero(texto: string): number | null` (aceita `"1,5"`, `"1.234,56"`, `"R$ 60"`, `" 12 "`)
- `lerReais(texto: string): Centavos | null`
- `arredondarPreco(c: Centavos, passo: Centavos): Centavos`: o mais próximo; `passo` 0 = não arredonda
- `normalizarBusca(s: string): string`: minúsculas, sem acentos (NFD + remover diacríticos), espaços colapsados

- [ ] **Passo 1: testes**

```ts
expect(formatarReais(173950)).toBe('R$ 1.739,50')
expect(formatarReais(5)).toBe('R$ 0,05')
expect(lerNumero('1,5')).toBe(1.5)
expect(lerNumero('1.234,56')).toBe(1234.56)
expect(lerReais('R$ 60')).toBe(6000)
expect(lerNumero('abc')).toBeNull()
expect(lerNumero('')).toBeNull()
expect(lerNumero('1,')).toBe(1)
expect(arredondarPreco(5993, 100)).toBe(6000)
expect(arredondarPreco(25007, 100)).toBe(25000)
expect(arredondarPreco(5993, 0)).toBe(5993)
expect(normalizarBusca('  Cartão  de VISITA')).toBe('cartao de visita')
expect(normalizarBusca('Lôna')).toContain('lona')
```

- [ ] **Passo 2:** rodar → FAIL. **Passo 3:** implementar. **Passo 4:** rodar → PASS. **Passo 5:** commit `feat: dinheiro e números pt-BR`.

---

### Tarefa 3: Encaixe (aproveitamento)

**Arquivos:** `src/shared/motor/encaixe.ts`, `tests/encaixe.test.ts`

**Interfaces — produz:**

```ts
export interface Peca { l: number; a: number }                 // cm
export interface Retangulo { x: number; y: number; l: number; a: number }
export interface EncaixeBobina { porLinha: number; linhas: number; comprimentoCm: number; girada: boolean; faixasPorPeca: number; aviso: string | null; desenho: Retangulo[] }
export interface EncaixeChapa  { porChapa: number; chapasFracao: number; chapasInteiras: number; girada: boolean; chapasPorPeca: number; aviso: string | null; desenho: Retangulo[] }
export interface EncaixeFolha  { porFolha: number; folhas: number; girada: boolean; aviso: string | null; desenho: Retangulo[] }
export interface OpcoesFolha { margemCm: number; espacoCm: number; sangriaCm: number }

encaixeBobina(peca: Peca, qtd: number, larguraUtilCm: number, espacoCm = 0): EncaixeBobina
encaixeChapa(peca: Peca, qtd: number, chapa: Peca): EncaixeChapa
encaixeFolha(peca: Peca, qtd: number, folha: Peca, op: OpcoesFolha): EncaixeFolha
```

Regras (spec 4.7):
- **Bobina:** testa a peça normal e girada. `porLinha = floor((W+e)/(l+e))`, `linhas = ceil(qtd/porLinha)`, `comprimento = linhas·a + (linhas−1)·e`. Escolhe o **menor comprimento**. Se não cabe em nenhuma orientação: `faixasPorPeca = ceil(lado_menor/W)`, `comprimento = qtd · faixasPorPeca · lado_maior` e o aviso `"Peça maior que a bobina: precisa de N faixas emendadas"`.
- **Chapa:** grade normal e girada (sem misturar). `porChapa` = a maior das duas. `chapasFracao = qtd/porChapa`, `chapasInteiras = ceil(...)`. Se não cabe: `chapasPorPeca = min(ceil(l/L)·ceil(a/A), girada)`, `chapasFracao = chapasInteiras = qtd·chapasPorPeca`, aviso com o número de chapas e emendas.
- **Folha:** a peça cresce `2·sangria` em cada lado; a área útil é a folha `− 2·margem`; mesma conta da grade; `folhas = ceil(qtd/porFolha)`. Se não cabe: `porFolha = 0`, `folhas = 0` e o aviso `"Não cabe na folha"`.
- `desenho`: retângulos de **uma** unidade (a primeira linha/chapa/folha), no máximo 200.

- [ ] **Passo 1: testes**

```ts
// adesivo de recorte 50x30, 1 un, bobina 120 → usa 30 cm (spec: "largura inteira")
expect(encaixeBobina({l:50,a:30},1,120).comprimentoCm).toBe(30)
// 10 un de 50x30 → 2 por linha deitado? escolhe o menor comprimento
expect(encaixeBobina({l:50,a:30},10,120).comprimentoCm).toBe(150)   // normal 2/linha × 5 linhas × 30 = 150; girada 4/linha × 3 × 50 = 150 (empate)
const r = encaixeBobina({l:50,a:20},6,120); expect(r.comprimentoCm).toBe(50); expect(r.girada).toBe(true)   // normal 2/linha × 3 × 20 = 60; girada 6/linha × 1 × 50 = 50
// peça maior que a bobina
const g = encaixeBobina({l:300,a:200},1,120); expect(g.faixasPorPeca).toBe(2); expect(g.aviso).toMatch(/maior/)
// placa 60x40 na chapa 200x100 → 6 por chapa
const c = encaixeChapa({l:60,a:40},1,{l:200,a:100}); expect(c.porChapa).toBe(6); expect(c.chapasFracao).toBeCloseTo(1/6); expect(c.chapasInteiras).toBe(1)
const cg = encaixeChapa({l:250,a:120},1,{l:200,a:100}); expect(cg.chapasPorPeca).toBe(4); expect(Number.isFinite(cg.chapasFracao)).toBe(true); expect(cg.aviso).not.toBeNull()
// cartão 9x5 em A4 sem margem → 12 por folha, 100 un = 9 folhas
const f = encaixeFolha({l:9,a:5},100,{l:21,a:29.7},{margemCm:0,espacoCm:0,sangriaCm:0}); expect(f.porFolha).toBe(12); expect(f.folhas).toBe(9)
// adesivo 6x6 com margem 1 e espaço 0,4 → 12 por folha, 50 un = 5 folhas
const ad = encaixeFolha({l:6,a:6},50,{l:21,a:29.7},{margemCm:1,espacoCm:0.4,sangriaCm:0}); expect(ad.porFolha).toBe(12); expect(ad.folhas).toBe(5)
expect(encaixeFolha({l:30,a:40},1,{l:21,a:29.7},{margemCm:0,espacoCm:0,sangriaCm:0}).aviso).toMatch(/Não cabe/)
expect(encaixeChapa({l:60,a:40},0,{l:200,a:100}).chapasFracao).toBe(0)
```

- [ ] **Passos 2–5:** FAIL → implementar → PASS → commit `feat: motor de encaixe`.

---

### Tarefa 4: Tipos do cadastro e custo dos componentes

**Arquivos:** `src/shared/motor/tipos.ts`, `src/shared/motor/componentes.ts`, `tests/componentes.test.ts`

**Interfaces — produz (`tipos.ts`):**

```ts
export type Centavos = number
export type TipoMaterial = 'bobina' | 'chapa' | 'folha' | 'barra' | 'unidade' | 'area' | 'lote'
export interface Lote { quantidade: number; custo: Centavos; prazoDias: number; maoDeObraPct: number | null }
export interface Material {
  id: number; nome: string; categoria: string; tipo: TipoMaterial
  custoCompra: Centavos; qtdCompra: number   // custo unitário = custoCompra/qtdCompra. bobina: por cm; area: por m²; demais: por unidade
  larguraCm: number | null                   // bobina: largura útil; chapa/folha: largura; barra: comprimento
  alturaCm: number | null                    // chapa/folha
  perdaPct: number; lotes: Lote[]; ativo: boolean; estimado: boolean
}
export type RegraQtd =
  | { tipo: 'fixa'; qtd: number }                              // unidades por peça
  | { tipo: 'area'; faces: number; sobraCm: number }           // m²: (L+2s)(A+2s)·faces
  | { tipo: 'perimetro'; faces: number }                       // cm: 2(L+A)·faces
  | { tipo: 'estrutura'; travessaCadaCm: number }              // cm: 2(L+A) + (ceil(L/t)−1)·A
  | { tipo: 'encaixe'; margemCm: number; espacoCm: number; sangriaCm: number } // bobina/chapa/folha
  | { tipo: 'folhas' }                                         // nº de folhas do componente 'encaixe' do produto
  | { tipo: 'lote' }
export interface Componente { materialId: number; regra: RegraQtd; arredondarCm: number | null }
export type CobrancaAcabamento = 'unidade' | 'metro_largura' | 'metro_contorno' | 'fixo' | 'folha'
export interface Acabamento { id: number; nome: string; cobranca: CobrancaAcabamento; custo: Centavos; sugestaoCadaCm: number | null; ativo: boolean; estimado: boolean }
export interface Faixa { ateQtd: number | null; maoDeObraPct: number }        // ordenadas; null = sem limite
export interface Produto {
  id: number; nome: string; categoria: string; origem: 'terceirizado' | 'propria'
  pedeMedida: boolean; larguraPadraoCm: number | null; alturaPadraoCm: number | null
  componentes: Componente[]; acabamentos: number[]; maoDeObraPct: number; faixas: Faixa[]
  entradaPct: number; prazoDias: number; temInstalacao: boolean; descricaoModelo: string
  ativo: boolean; favorito: boolean; estimado: boolean
}
export interface Config { valorMinimo: Centavos; passoArredondamento: Centavos }
export interface Cadastro { materiais: Map<number, Material>; acabamentos: Map<number, Acabamento>; produtos: Map<number, Produto>; config: Config }
```

**Produz (`componentes.ts`):**

```ts
export interface LinhaCusto { rotulo: string; materialId: number | null; quantidade: number; unidade: string; custo: number /* centavos, fracionário */ }
export interface ResultadoComponentes { linhas: LinhaCusto[]; material: number; encaixe: { tipo: 'bobina' | 'chapa' | 'folha'; resultado: EncaixeBobina | EncaixeChapa | EncaixeFolha; material: Material } | null; avisos: string[] }
custoComponentes(p: Produto, medida: Peca | null, qtd: number, loteQtd: number | null, cad: Cadastro, cobrarChapaInteira: boolean): ResultadoComponentes
```

Regras:
- Quantidade **por peça** × `qtd`. Para `perimetro` e `estrutura`, o `arredondarCm` arredonda para cima **por peça** (cavalete: 680 → 700).
- Custo por tipo de material: `unidade` qtd × unit; `area` m² × unit (sem perda); `barra` cm/larguraCm × custoCompra/qtdCompra (fração); `bobina` com `encaixe` → `comprimentoCm` × unit/cm × (1 + perda); `chapa` com `encaixe` → `chapasFracao` (ou `chapasInteiras` se `cobrarChapaInteira` ou se houver aviso de peça maior) × unit; `folha` com `encaixe` → `folhas` × unit; `folhas` → (folhas do encaixe) × unit; `lote` → custo do lote escolhido, **uma vez** (não multiplica pela qtd). Nos produtos de lote, `quantidade = loteQtd` (o formulário preenche ao escolher o lote), e o PDF mostra "1000 un".
- Material inativo: calcula e adiciona o aviso `"Material inativo: <nome>"`. `loteQtd` inexistente no material → aviso e custo 0.

- [ ] **Passo 1: testes** (cadastros mínimos montados no próprio teste com os valores da spec)

```ts
// painel 300x100: lona area sobra 10 → 3,84 m² × 3100 = 11904; ferro estrutura t=100 arred 100 → 1000 cm → 1000/600 × 3500 = 5833,33; fixação (unidade 50 por metro) estrutura → 10 × 50 = 500
expect(r.material).toBeCloseTo(18237.33, 1)
// cavalete 70x100: lona area faces 2 → 1,4 m² = 4340; ferro perímetro faces 2 arred 100 → 700 cm = 4083,33; parafusos fixa 1 = 200
expect(cav.material).toBeCloseTo(8623.33, 1)
// placa 60x40: PVC encaixe → 6990/6 = 1165; adesivo area → 624
expect(placa.material).toBeCloseTo(1789, 0)
expect(placaInteira.material).toBeCloseTo(6990 + 624, 0)   // cobrarChapaInteira
// cartão Canon 100: papel 785/9 por folha × 9 = 785; tinta 50 × 9; depreciação 20 × 9
expect(cartao.material).toBeCloseTo(1415, 0)
// vinil recorte 50x30 1 un, bobina 120, R$ 26/m (2600 por 100 cm), perda 10% → 30 cm × 26 × 1,1 = 858
expect(vinil.material).toBeCloseTo(858, 0)
expect(comInativo.avisos).toContain('Material inativo: Lona brilho')
```

- [ ] **Passos 2–5:** FAIL → implementar → PASS → commit `feat: custo dos componentes da receita`.

---

### Tarefa 5: calcularItem

**Arquivos:** `src/shared/motor/item.ts`, `tests/item.test.ts`

**Interfaces — consome** `custoComponentes`, `arredondarPreco`. **Produz:**

```ts
export interface AcabamentoEscolhido { acabamentoId: number; quantidade: number | null }   // null = sugestão automática
export interface ItemEntrada {
  produtoId: number | null                 // null = item de preço livre
  quantidade: number | null; larguraCm: number | null; alturaCm: number | null; loteQtd: number | null
  acabamentos: AcabamentoEscolhido[]; instalacao: Centavos; arte: Centavos
  maoDeObraPct: number | null              // sobrescreve o do produto/faixa
  precoAlvo: Centavos | null               // digitou o preço → calcula o % resultante
  precoManual: Centavos | null             // sobrescreve o total (registrado)
  cobrarChapaInteira: boolean; descricaoLivre: string | null
}
export interface ItemCalculado {
  linhas: LinhaCusto[]; material: Centavos; maoDeObraPct: number; maoDeObra: Centavos
  instalacao: Centavos; arte: Centavos; precoCalculado: Centavos | null; total: Centavos | null; unitario: Centavos | null
  ajustadoManualmente: boolean; descricao: string; encaixe: ResultadoComponentes['encaixe']; avisos: string[]; sugestaoQtd: number | null
}
calcularItem(e: ItemEntrada, cad: Cadastro): ItemCalculado
pctDaFaixa(p: Produto, qtd: number, loteQtd: number | null, lote: Lote | null): number
```

Regras (spec 4.1, 4.5, 4.6, 4.9, 4.10):
- `material` = componentes + acabamentos. Acabamento: `unidade` × qtd (sugestão = `ceil(perímetro/sugestaoCadaCm)` por peça); `metro_largura` = L/100 × qtd de bastões (padrão 2 por peça); `metro_contorno` = perímetro/100; `fixo` por peça; `folha` × folhas do encaixe.
- `total = arredondarPreco(round(material × (1 + pct/100)) + instalacao + arte, config.passoArredondamento)`, com `material` fracionário na conta. O campo `ItemCalculado.material` guarda `round(material)` (painel 300×100 → 18237).
- Máquinas (tinta, depreciação, plotter) são materiais tipo `unidade` na categoria "Máquinas". A tela de Materiais tem esse filtro; não há tela separada. [decisão do plano]
- `% =` `maoDeObraPct` informado › `maoDeObraPct` do lote › faixa da quantidade › produto.
- **Faixas sem salto para baixo:** se a qtd está numa faixa > 1, `total = max(total, total calculado com qtd = ateQtd da faixa anterior)`.
- `precoAlvo`: `pct = ((precoAlvo − instalacao − arte)/material − 1) × 100`, mostrado com 1 casa.
- `precoManual` → `total = precoManual` e `ajustadoManualmente = true`.
- Item livre (`produtoId null`): `total = precoManual`, `material = 0`, `maoDeObra = total`.
- Entrada inválida (qtd ≤ 0/null, medida faltando quando `pedeMedida`, encaixe "Não cabe") → `total = null` e um aviso, sem lançar exceção.
- `sugestaoQtd`: quando há encaixe em folha, `folhas × porFolha` se for maior que a qtd.
- `descricao`: `descricaoModelo` com `{qtd} {produto} {L}x{A}cm {acabamentos}` preenchidos (`"Placa PVC 60x40cm"`). Item livre usa `descricaoLivre`.
- `unitario = round(total / qtd)`.

- [ ] **Passo 1: testes**

```ts
expect(calcularItem({...base, produtoId: PLACA, quantidade: 1, larguraCm: 60, alturaCm: 40}, cad).total).toBe(6000)
expect(calcularItem({...base, produtoId: PLACA, quantidade: 1, larguraCm: null, alturaCm: 40}, cad).total).toBeNull()
expect(calcularItem({...base, produtoId: PLACA, quantidade: 0, larguraCm: 60, alturaCm: 40}, cad).avisos.length).toBeGreaterThan(0)
const alvo = calcularItem({...base, produtoId: PLACA, quantidade: 1, larguraCm: 60, alturaCm: 40, precoAlvo: 6000}, cad); expect(alvo.maoDeObraPct).toBeCloseTo(235.4, 1)
const man = calcularItem({...base, produtoId: PLACA, quantidade: 1, larguraCm: 60, alturaCm: 40, precoManual: 7000}, cad); expect(man.total).toBe(7000); expect(man.ajustadoManualmente).toBe(true)
const inst = calcularItem({...base, produtoId: ADESIVO, quantidade: 1, larguraCm: 50, alturaCm: 30, instalacao: 3000}, cad); expect(inst.total).toBe(semInst.total! + 3000)
// faixas: 101 cartões nunca abaixo de 100
expect(calcularItem({...cartao, quantidade: 101}, cad).total!).toBeGreaterThanOrEqual(calcularItem({...cartao, quantidade: 100}, cad).total!)
expect(calcularItem({...cartao, quantidade: 100}, cad).sugestaoQtd).toBe(108)
expect(calcularItem({...base, produtoId: null, quantidade: 1, precoManual: 2000, descricaoLivre: 'Arte'}, cad).total).toBe(2000)
```

- [ ] **Passos 2–5:** FAIL → implementar → PASS → commit `feat: cálculo do item`.

---

### Tarefa 6: Totais do orçamento

**Arquivos:** `src/shared/motor/orcamento.ts`, `tests/orcamento.test.ts`

**Interfaces — produz:**

```ts
export interface OpcoesTotais { desconto: { tipo: 'reais' | 'pct'; valor: number } | null; aplicarMinimo: boolean; entradaPct: number }
export interface Totais { subtotal: Centavos; desconto: Centavos; ajusteMinimo: Centavos; total: Centavos; entrada: Centavos; restante: Centavos; minimoAplicado: boolean }
calcularTotais(totaisItens: Centavos[], op: OpcoesTotais, config: Config): Totais
entradaPadrao(produtos: Produto[]): number   // maior entradaPct entre os itens
```

Ordem: subtotal → desconto → mínimo (se `aplicarMinimo` e `0 < total < valorMinimo`) → entrada `= round(total × pct/100)` → restante.

- [ ] **Passo 1: testes**

```ts
const cfg = { valorMinimo: 5000, passoArredondamento: 100 }
expect(calcularTotais([190000, 58500], {desconto:null, aplicarMinimo:true, entradaPct:70}, cfg)).toMatchObject({ total: 248500, entrada: 173950, restante: 74550 })
expect(calcularTotais([2000], {desconto:null, aplicarMinimo:true, entradaPct:50}, cfg)).toMatchObject({ total: 5000, ajusteMinimo: 3000, minimoAplicado: true })
expect(calcularTotais([2000, 20000], {desconto:null, aplicarMinimo:true, entradaPct:50}, cfg)).toMatchObject({ total: 22000, minimoAplicado: false })
expect(calcularTotais([2000], {desconto:null, aplicarMinimo:false, entradaPct:50}, cfg).total).toBe(2000)
expect(calcularTotais([10000], {desconto:{tipo:'pct',valor:10}, aplicarMinimo:true, entradaPct:50}, cfg)).toMatchObject({ desconto: 1000, total: 9000 })
expect(calcularTotais([], {desconto:null, aplicarMinimo:true, entradaPct:50}, cfg).total).toBe(0)
```

- [ ] **Passos 2–5:** FAIL → implementar → PASS → commit `feat: totais, mínimo e entrada`.

---

### Tarefa 7: Cadastro inicial + gabaritos

**Arquivos:** `seed/cadastro-inicial.json`, `src/shared/seed.ts`, `tests/gabaritos.test.ts`

**Interfaces — produz:** `seedParaCadastro(json: SeedJson): Cadastro` e o tipo `SeedJson` (mesmos campos dos tipos da Tarefa 4, com ids numéricos atribuídos no JSON, mais `categorias: {nome, icone, ordem}[]`, `fornecedores: {id, nome}[]`, `precosFornecedor: {materialId, fornecedorId, custoCompra, qtdCompra, padrao}[]`, `empresa`, `condicoes: string[]`, `equipe: string[]`).

Conteúdo do seed (valores da spec, seções 4.3–4.9, 5; tabela do prompt para terceirizados):
- **Materiais:** os da spec 4.3 (custo de compra como foi comprado: `custoCompra 12000, qtdCompra 450` para o vinil verde); terceirizados de área (adesivos e lonas do prompt, tipo `area`); camisetas (`unidade`); cartões e panfletos (`lote`, com todos os lotes e prazos da spec 4.2); tinta Canon 50, depreciação Canon 20, plotter 30 (tipo `unidade`, categoria "Máquinas"); fixação 50 por metro; parafusos 200. Perda: 10% em bobina, 0 no resto. Estimados com `estimado: true`.
- **Acabamentos:** spec 4.5.
- **Produtos** (com o % calibrado): Cartão 4x0 (118,2), Cartão 4x1 (100, estimado), Cartão 4x4 (100), Cartão 4x4 lam. fosca + verniz (100, estimado), panfletos de cada formato (100, estimado), Camiseta MC (66,7, entrada 70), Camiseta ML (62,5, entrada 70), Placa PVC + adesivo impresso (235), Cavalete (190, medida padrão 70×100), Painel (200), Banner (285; acabamentos bastão+cordão), Adesivo impresso brilho/fosco/transparente/perfurado/blackout (100, estimado, temInstalacao), Lona brilho/fosca/backlight (100, estimado), Adesivo de recorte de cada vinil (100, estimado, temInstalacao), Cartão Canon (faixas 465/420/355 com limites 100/250/∞), Adesivo com contorno Canon (265), Item de preço livre.
- **Config:** mínimo 5000, arredondamento 100. **Equipe:** `["Josevaldo", "EXEMPLO — ajustar", "EXEMPLO — ajustar"]`. **Categorias:** as 14 do prompt. **Empresa e condições:** do prompt.

- [ ] **Passo 1: `tests/gabaritos.test.ts`**, um `test` por linha da spec seção 6, buscando os produtos **pelo nome** no seed:

```ts
const g = (nome: string, e: Partial<ItemEntrada>) => calcularItem({ ...vazio, produtoId: idPorNome(nome), ...e }, cad).total
test('1 cartão 4x0 1000', () => expect(g('Cartão 4x0', { quantidade: 1000, loteQtd: 1000 })).toBe(12000))
test('2 cartão 4x4 1000', () => expect(g('Cartão 4x4', { quantidade: 1000, loteQtd: 1000 })).toBe(13000))
test('3 camiseta MC 38', () => expect(g('Camiseta sublimação manga curta', { quantidade: 38 })).toBe(190000))
test('4 camiseta ML 9', () => expect(g('Camiseta sublimação manga longa', { quantidade: 9 })).toBe(58500))
test('5 totais camisetas', () => expect(calcularTotais([190000, 58500], {desconto:null, aplicarMinimo:true, entradaPct:70}, cad.config)).toMatchObject({ entrada: 173950, restante: 74550 }))
test('6 placa PVC 60x40', () => expect(g('Placa PVC + adesivo impresso', { quantidade: 1, larguraCm: 60, alturaCm: 40 })).toBe(6000))
test('7 cavalete 70x100', () => expect(g('Cavalete', { quantidade: 1, larguraCm: 70, alturaCm: 100 })).toBe(25000))
test('8 cartão Canon 100', () => expect(g('Cartão de visita (Canon)', { quantidade: 100, larguraCm: 9, alturaCm: 5 })).toBe(8000))
test('9 adesivo contorno 50', () => expect(g('Adesivo com corte de contorno (Canon)', { quantidade: 50, larguraCm: 6, alturaCm: 6 })).toBe(6000))
test('10/11 mínimo', ...)            // como na Tarefa 6, com cad.config do seed
test('receita painel 300x100', () => expect(calcularItem({ ...vazio, produtoId: idPorNome('Painel'), quantidade: 1, larguraCm: 300, alturaCm: 100 }, cad).material).toBe(18237))
```

Se um gabarito **não bater**, não altere o teste nem o %: imprima a conta (`linhas`) e pare para mostrar ao dono (spec 6).

- [ ] **Passos 2–4:** FAIL → escrever seed e `seedParaCadastro` → PASS. **Passo 5:** commit `feat: cadastro inicial e gabaritos`.

---

### Tarefa 8: Banco de dados

**Arquivos:** `src/main/db/abrir.ts`, `src/main/db/migracoes.ts`, `src/main/db/repositorio.ts`, `tests/banco.test.ts`

**Interfaces — produz:**
- `abrirBanco(caminho: string): Database`: `journal_mode=DELETE`, `busy_timeout=5000`, `foreign_keys=ON`; roda as migrações por `user_version`; se o banco estiver vazio, insere o seed.
- Tabelas: `categoria`, `fornecedor`, `material` (+ `lotes_json`), `material_preco` (fornecedor, custo, qtd, padrão), `material_historico` (material_id, data ISO, custo_antigo, custo_novo, qtd), `acabamento`, `produto` (+ `faixas_json`, `acabamentos_json`), `produto_componente` (produto_id, material_id **FK RESTRICT**, regra_json, arredondar_cm, ordem), `config` (chave/valor), `equipe`.
- `Repositorio` (classe que recebe `Database`). Cada gravação é uma transação `BEGIN IMMEDIATE` (`db.transaction(...).immediate`):
  - `carregarCadastro(): Cadastro` (o material usa o preço do fornecedor padrão)
  - `listar<Entidade>()` / `salvar<Entidade>(e)` / `desativar<Entidade>(id)` para material, acabamento, produto, fornecedor, categoria
  - `salvarMaterial` grava no histórico quando o custo unitário muda
  - `historicoMaterial(id): {data, custoAntigo, custoNovo}[]`
  - `usadoEm(materialId): {id, nome}[]`
  - `excluirMaterial(id)`: lança `Error('Material usado em: ...')` se estiver em uso
  - `reajustarCategoria(categoria: string, pct: number): number` (quantos materiais mudou; grava no histórico)
  - `duplicarProduto(id): number` (copia a receita com o nome `"<nome> (cópia)"`)
  - `alternarFavorito(produtoId)`
  - `lerConfig()` / `salvarConfig(c)`

- [ ] **Passo 1: testes** (banco em arquivo temporário)

```ts
test('banco novo recebe seed e os gabaritos continuam passando', ...)   // carregarCadastro() → gabarito 6 = 6000
test('subir a lona muda banner, cavalete e painel', () => {
  const antes = precos(['Banner','Cavalete','Painel']); repo.salvarMaterial({ ...lona, custoCompra: 3500 })
  const depois = precos(['Banner','Cavalete','Painel']); depois.forEach((v, i) => expect(v).toBeGreaterThan(antes[i]))
  expect(repo.historicoMaterial(lona.id)).toHaveLength(1)
})
test('não exclui material em uso', () => expect(() => repo.excluirMaterial(lona.id)).toThrow(/Painel/))
test('reajuste de 8% em Adesivos', () => { const n = repo.reajustarCategoria('Adesivos', 8); expect(n).toBeGreaterThan(0) /* adesivo brilho 2600 → 2808 */ })
test('duplicar produto copia receita', ...)
test('material inativo continua calculando com aviso', ...)
test('dois Repositorio no mesmo arquivo gravam sem perder dado', ...)   // duas conexões, gravações alternadas
```

- [ ] **Passos 2–5:** FAIL → implementar → PASS → commit `feat: banco sqlite, histórico e reajuste`.

---

### Tarefa 9: IPC e preload

**Arquivos:** `src/main/ipc.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/api.d.ts`

**Interfaces — produz** `window.api` com um método por função pública do `Repositorio` (mesmos nomes e tipos, retornando `Promise`), mais `calcularItem(e: ItemEntrada): Promise<ItemCalculado>` (o main usa o `Cadastro` em cache, invalidado a cada gravação). Canal `ipcMain.handle('repo:<nome>')`. Banco em `app.getPath('userData')/jr-orcamentos.db` por enquanto. A escolha do local é da Etapa 4.

Erros do repositório chegam ao renderer como `{ erro: string }`, nunca como exceção não tratada.

- [ ] **Passo 1:** teste `tests/ipc.test.ts` que chama a função `registrarIpc(repo, handleFake)` e verifica que `calcularItem` devolve 6000 para a placa e que `excluirMaterial` em uso devolve `{ erro: /Painel/ }`.
- [ ] **Passos 2–5:** FAIL → implementar → PASS (`npm test` e `npm run dev` sem erro no console) → commit `feat: ipc`.

---

### Tarefa 10: Interface — shell, estilo B e telas de cadastro simples

**Arquivos:** `tokens.css`, `App.tsx`, `CampoReais.tsx`, `CampoMedida.tsx`, `telas/Materiais.tsx`, `telas/Acabamentos.tsx`, `telas/Fornecedores.tsx`, `telas/Categorias.tsx`, `tests/ui/campos.test.tsx`

- Shell: barra lateral (Início [vazio por enquanto], Simulador, Produtos, Materiais, Acabamentos, Fornecedores, Categorias), com o logo no topo e a faixa CMYK inclinada fina sob o logo (as 4 cores, como no PDF B).
- `CampoReais` / `CampoMedida`: aceitam digitação pt-BR via `lerReais`/`lerNumero` e mostram o valor formatado ao sair do campo.
- **Materiais:** tabela com busca (`normalizarBusca`) e filtro por categoria. O editor muda os campos conforme o `tipo` (bobina: largura útil + "comprei ___ cm por R$ ___"; chapa: L×A + custo; folha: formato + "pacote de ___ folhas por R$ ___"; barra: comprimento + custo; lote: tabela de lotes). Mostra o custo unitário calculado, a seção **"Usado em"**, o **histórico** com um gráfico de linha simples em SVG feito à mão (sem biblioteca), os preços por fornecedor com o padrão marcado e o selo "estimado — conferir". Botão **"Reajustar categoria…"** (% → confirmação mostrando quantos materiais mudam).
- **Acabamentos, Fornecedores, Categorias:** tabela + editor. Categoria com nome, ícone (escolha numa lista de ícones Lucide) e ordem.

- [ ] **Passo 1: testes** em `campos.test.tsx`: digitar `"1.234,56"` no `CampoReais` chama `onChange(123456)`; digitar `"abc"` chama `onChange(null)` e mostra o campo como inválido.
- [ ] **Passos 2–4:** FAIL → implementar → PASS.
- [ ] **Passo 5 — verificação manual (`npm run dev`):** mudar o custo da lona brilho de 31 para 35 → aparece no histórico; tentar excluir a lona → mensagem "Usado em: Banner, Cavalete, Painel…"; reajustar Adesivos em 8% → adesivo brilho vai a R$ 28,08.
- [ ] **Passo 6:** commit `feat: telas de cadastro`.

---

### Tarefa 11: Editor de produto (receita)

**Arquivos:** `telas/Produtos.tsx`, `telas/ProdutoEditor.tsx`, `tests/ui/produto-editor.test.tsx`

- Lista com busca, categoria, ★ favorito e botão **Duplicar**.
- O editor tem o campo **Origem** (Terceirizado/Própria), que muda o que aparece: terceirizado mostra só "material do fornecedor" (um componente `area`/`unidade`/`lote`); própria mostra a **lista de componentes** (material + regra + parâmetros da regra + arredondamento), com o texto da regra em português ("lona: largura × altura × 2 faces + 10 cm de sobra").
- Campos: % de mão de obra, **faixas de quantidade** (tabela até/%), entrada %, prazo, pede medida e medida padrão, tem instalação, acabamentos disponíveis, modelo da descrição.
- Painel lateral **"Prévia"**: usa `calcularItem` com a medida padrão (ou 1 un) e mostra o preço ao vivo enquanto se edita a receita.

- [ ] **Passo 1: teste:** alterar o % de mão de obra da Placa de 235 para 300 atualiza a prévia de R$ 60,00 para R$ 72,00 (`round(1789 × 4) = 7156` → passo 100 → `R$ 72,00`).
- [ ] **Passos 2–4:** FAIL → implementar → PASS.
- [ ] **Passo 5 — manual:** duplicar "Panfleto 10x15 4x0", trocar para 10×20 e mudar os lotes → aparece na lista.
- [ ] **Passo 6:** commit `feat: editor de produto`.

---

### Tarefa 12: Simulador de preço (formulário de item reutilizável)

**Arquivos:** `componentes/FormularioItem.tsx`, `componentes/EncaixeSvg.tsx`, `componentes/DetalheCusto.tsx`, `telas/Simulador.tsx`, `tests/ui/formulario-item.test.tsx`

**Interfaces — produz** (a Etapa 2 vai usar na janela "Adicionar produto"):
```ts
<FormularioItem produto={Produto} valor={ItemEntrada} onChange={(e: ItemEntrada) => void} resultado={ItemCalculado | null} />
<EncaixeSvg encaixe={ItemCalculado['encaixe']} />      // bobina/chapa/folha em escala, peças em ciano claro, sobra em cinza
<DetalheCusto item={ItemCalculado} />                  // linhas de custo, material, % e mão de obra, avisos
```

- O simulador mostra a escolha do produto (busca) + o `FormularioItem` + o preço grande ao vivo + `EncaixeSvg` + `DetalheCusto`. Recalcula a cada tecla, com debounce de 150 ms.
- O formulário mostra só o que o produto usa: quantidade (ou o seletor de lote), L×A (já com a medida padrão), acabamentos (com a quantidade sugerida editável), instalação (só se `temInstalacao`), arte, % de mão de obra **ou** preço alvo / R$ por m², "Cobrar chapa inteira" (só quando há encaixe em chapa) e a sugestão "com as mesmas N folhas saem X" com o botão **Usar**.

- [ ] **Passo 1: testes:** escolher o Cavalete → L×A vem 70×100 e o preço mostra `R$ 250,00`; apagar a largura → o preço mostra `—` e aparece o aviso; ligar "Cobrar chapa inteira" na Placa → o preço sobe.
- [ ] **Passos 2–4:** FAIL → implementar → PASS.
- [ ] **Passo 5 — manual:** painel 300×100 mostra o material R$ 182,37 e o desenho; cartão Canon 100 mostra 12 por folha e o desenho da A4; adesivo recorte 300×200 mostra o aviso de faixas emendadas.
- [ ] **Passo 6:** `npm test` inteiro verde. Commit `feat: simulador de preço`.

---

## Ao terminar a Etapa 1

Diga ao dono: o que foi feito, como abrir (`npm run dev`), o que testar no Simulador (gabaritos 6–9 e painel), onde ficam os "estimado — conferir" para revisar, e que a próxima etapa é o orçamento + PDF.
