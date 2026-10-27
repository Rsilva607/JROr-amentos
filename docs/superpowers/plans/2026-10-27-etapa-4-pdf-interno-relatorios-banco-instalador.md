# Etapa 4 — PDF interno, relatórios, Configurações, banco em rede, backup e instalador: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O dono passa a usar um banco único na pasta compartilhada, começando sem orçamentos e clientes, na OS 001. Fecha o mês em Relatórios (aprovados, lucro, material por fornecedor) e imprime o PDF do mês. Cada orçamento tem PDF interno. Configurações edita empresa/logo/orçamento/mensagens e escolhe o banco (pasta compartilhada) e o backup. O programa sai como instalador `.exe` com README.

**Architecture:** Regras dos números em `src/shared/relatorios.ts` (puras, usadas pela tela, pelo PDF do mês e pelo CSV, para os números baterem). O repositório entrega os orçamentos aprovados do período. No main: `local.ts` (configuração deste computador, fora do banco), `backup.ts` (backup/restauração com a API do SQLite) e `abrirBanco` que **não cria** arquivo, salvo em "Criar banco novo". Trocar ou restaurar o banco **reinicia o programa** (`app.relaunch()`): os canais IPC ficam presos ao repositório aberto na inicialização. PDFs novos reutilizam a janela oculta de `gerarPdfCliente` com rotas novas.

**Tech Stack:** a mesma das Etapas 1–3; nova dependência de desenvolvimento só `electron-builder` (Task 8).

**Spec:** `docs/superpowers/specs/2026-10-27-etapa-4-design.md` (autoridade desta etapa; a seção 12 traz as decisões finas) + `prompt-sistema-orcamento-jr.md` ("PDF", "Relatórios", "Requisitos técnicos") + `docs/especificacao-sistema-orcamento.md` §3.
**Referência visual aprovada pelo dono (obrigatória):** `.superpowers/prototipo/e4-relatorios.png`, `e4-pdf-mes.png`, `e4-pdf-interno.png`, `e4-config-empresa.png` e `e4-config-banco.png`. Fontes ao lado: `relatorios.html`, `pdf-mes.html`, `pdf-interno.html`, `configuracoes.html`, `etapa4.css`, `pdf-e4.css` e `e4-dados.js`.

## Global Constraints

- Tudo em pt-BR; `R$ 1.234,56`; `dd/mm/aaaa`; dinheiro em centavos; todo preço passa por `resumir` / motor (nenhuma conta de dinheiro na UI).
- Toda gravação via `escrever` (IMMEDIATE); erros como `Resposta {ok:false}`; renderer usa `chamar`/`tentar`.
- Datas "hoje" são locais, no formato `AAAA-MM-DD` (`hojeLocal`). Datas com hora são ISO; o dia de uma data ISO é o dia **local** (`dataLocal`).
- Mantidos: `journal_mode=DELETE`, `busy_timeout` 5000, OS gerada dentro da transação, `versao` contra sobrescrita.
- "Lucro" = `resumir(...).lucro` (mão de obra − desconto + ajuste do mínimo). Identidade obrigatória por pedido e no total: **faturamento = material + instalação e arte + lucro**, centavo por centavo.
- Pedido aprovado no período = status `producao` ou `entregue` e data de aprovação (`aprovado_em`, senão `entregue_em`, senão `data`) dentro do período. Cancelados nunca contam.
- Carga que falha mostra erro, não estado vazio. Botões assíncronos protegidos contra clique duplo.
- Telas e PDFs novos: prints com Playwright (`playwright-core` em `C:\Users\Admin\AppData\Local\Temp\claude\C--Users-Admin-Documents-Or-amento-JR-Comunica--o\552444ee-d114-459d-a6fd-7faed2c3982b\scratchpad\pw`, `chromium.launch({channel:'msedge'})`, `window.api`/`window.sistema` falsos com dados do seed) em `.superpowers/prototipo/t4-*.png`, comparados com os protótipos `e4-*`.
- **CSS**: regras de componente que estilizam `input` usam o mesmo seletor de tipo da regra geral (ex.: `.x input[type=search]`), porque os CSS carregam em ordem variável.
- Nunca criar banco vazio no caminho configurado. Nunca migrar o esquema sem um backup "antes-de-atualizar" gravado.

## Review Focus

1. **Pasta compartilhada fora do ar ao abrir** (computador do dono desligado) → tela "Banco de dados inacessível" com o caminho, "Tentar de novo" e "Escolher outro arquivo…"; **nenhum arquivo é criado** no caminho. *Testes nas Tasks 3 e 4.*
2. **Restaurar um backup antigo** (esquema v3, OS mais baixa) → backup "antes-de-restaurar" existe, migrações rodam, e a próxima OS = maior entre a do backup e a do banco anterior. *Teste na Task 3.*
3. **Pedido com desconto e com ajuste de valor mínimo** → tela, PDF do mês, PDF interno e CSV mostram os mesmos números e a identidade fecha. *Testes nas Tasks 1, 5 e 7.*
4. **Aprovação perto da meia-noite / virada de mês** (`aprovado_em` ISO às 23:30 do dia 31, horário local) → conta no mês local certo. *Teste na Task 1.*
5. **Banco atualizado por uma versão mais nova** aberto num computador ainda não atualizado → recusa com "Instale a versão nova neste computador", sem tocar no arquivo. *Testes nas Tasks 3 e 4.*

---

## Mapa de arquivos

```
src/shared/relatorios.ts                      novo: dataAprovacao, montarRelatorio, csvRelatorio, períodos
src/shared/orcamento.ts                       numerosInicio usa dataAprovacao
src/main/db/repositorio.ts                    dadosRelatorio, lerOrcamento com datas, status fora do UPDATE, logo
src/main/db/abrir.ts                          abre sem criar; ErroBanco; backup antes de migrar
src/main/local.ts                             novo: configuração deste computador (userData/config-local.json)
src/main/backup.ts                            novo: fazerBackup, limpar, último, validar, restaurar
src/main/index.ts, src/main/sistema.ts, src/preload/index.ts, src/shared/api.ts   canais novos
src/main/pdf.ts                               gerarPdf(hash) genérico
src/renderer/src/main.tsx                     rotas #pdf-interno, #pdf-mes, #pdf-relatorio
src/renderer/src/pdf/PdfInterno.tsx, PdfMes.tsx, PdfRelatorio.tsx, pdf-interno.css   novos
src/renderer/src/telas/BancoIndisponivel.tsx  novo
src/renderer/src/telas/Configuracoes.tsx (+ estilo/config.css)       novo
src/renderer/src/telas/Relatorios.tsx (+ estilo/relatorios.css)      novo
electron-builder.yml, build/icon.ico, README.md, package.json         instalador
tests/relatorios-regras.test.ts, tests/relatorios-banco.test.ts, tests/backup.test.ts,
tests/ui/pdf-interno.test.tsx, tests/ui/configuracoes.test.tsx, tests/ui/relatorios.test.tsx, tests/ui/banco-indisponivel.test.tsx
```

---

### Task 1: Regras dos relatórios

**Files:** Create `src/shared/relatorios.ts`, `tests/relatorios-regras.test.ts`. Modify `src/shared/orcamento.ts` (`numerosInicio`).

**Interfaces — Consumes:** `Orcamento`, `resumir(o, config)`, `dataLocal`, `hojeLocal`, `diasEntre` de `src/shared/orcamento.ts`; `Config` do motor.

**Interfaces — Produces:**

```ts
export interface Periodo { de: string; ate: string }            // AAAA-MM-DD, inclusivo
export function periodoDoMes(ano: number, mes: number): Periodo  // mes 1–12
export function rotuloPeriodo(p: Periodo): string                // "Outubro de 2026" se for um mês inteiro; senão "01/10/2026 a 15/10/2026"
export function dataAprovacao(o: { aprovadoEm: string | null; entregueEm: string | null; data: string }): string  // AAAA-MM-DD local
export function noPeriodo(dia: string, p: Periodo): boolean

/** Um orçamento aprovado, já lido do banco (Task 2). */
export interface PedidoRelatorio {
  orcamento: Orcamento; aprovadoEm: string | null; entregueEm: string | null
  categoriaDoItem: (string | null)[]            // mesma ordem de orcamento.itens; null = preço livre
}
export interface OrcadoRelatorio { atendente: string; data: string; total: Centavos; status: StatusOrcamento }
export interface DadosRelatorio {
  periodo: Periodo; aprovados: PedidoRelatorio[]; orcados: OrcadoRelatorio[]   // orcados = criados no período (todos os status)
  fornecedorDoMaterial: Record<number, string>  // materialId → nome do fornecedor padrão atual
  config: Config
}
export interface LinhaPedido {
  id: number; os: number; aprovado: string; clienteNome: string; telefone: string; resumoItens: string; atendente: string
  status: 'producao' | 'entregue'; total: Centavos; material: Centavos; instalacaoArte: Centavos; lucro: Centavos
}
export interface Relatorio {
  periodo: Periodo
  aprovados: number; orcados: number; taxaFechamento: number   // inteiro, pode passar de 100
  orcadoValor: Centavos                                        // soma dos criados no período, sem cancelados
  faturamento: Centavos; material: Centavos; instalacaoArte: Centavos; lucro: Centavos
  porFornecedor: { nome: string; valor: Centavos }[]           // desc; inclui "Acabamentos" e "Sem fornecedor" se houver; soma = material
  servicos: { categoria: string; pedidos: number; valor: Centavos }[]   // desc por valor; "Preço livre" para item sem produto
  clientes: { nome: string; pedidos: number; valor: Centavos }[]        // top 5
  atendentes: { nome: string; orcados: number; aprovados: number; taxa: number; valor: Centavos }[]
  pedidos: LinhaPedido[]                                       // ordem de aprovação
}
export function montarRelatorio(d: DadosRelatorio): Relatorio
export function csvRelatorio(r: Relatorio): string             // começa com '\uFEFF'; separador ';'; decimal com vírgula; uma seção por quadro
```

Regras que os testes fixam (design §4 e §12.1):
- Por pedido: `total`/`lucro` de `resumir(orcamento, orcamento.valorMinimo !== undefined ? { ...config, valorMinimo: orcamento.valorMinimo } : config)`; `material` = Σ `calculado.material` arredondado por item (`Math.round`); `instalacaoArte` = Σ `instalacao + arte`. Se a identidade não fechar por arredondamento, a diferença vai para `material` (o lucro é o que o resto do sistema mostra).
- Por fornecedor: cada linha de `calculado.linhas` com `materialId` → `fornecedorDoMaterial[materialId] ?? 'Sem fornecedor'`; linha com `materialId: null` → `'Acabamentos'`. Por item, a diferença entre o `material` arredondado do item e a soma das linhas arredondadas vai para a maior linha com fornecedor do item (senão `'Sem fornecedor'`).

- [ ] **Step 1: testes** em `tests/relatorios-regras.test.ts` (orçamentos montados com o motor e o cadastro de teste, como em `tests/orcamento-regras.test.ts`):

```ts
test('identidade: faturamento = material + instalação e arte + lucro, por pedido e no total', …)
test('pedido com desconto e com ajuste de mínimo fecha a identidade e usa o valorMinimo congelado', …)
test('soma por fornecedor = material, com linha "Acabamentos" e "Sem fornecedor"', …)
test('cancelado e aguardando não contam; aprovado fora do período não conta', …)
test('dataAprovacao: aprovado_em › entregue_em › data', …)
test('aprovado_em 2026-10-31T23:30 local conta em outubro; 2026-11-01T00:10 local conta em novembro', …)
test('taxa de fechamento pode passar de 100', …)
test('serviços por categoria (pedidos distintos), "Preço livre" para item sem produto', …)
test('clientes: top 5 por valor; atendentes com orçados, aprovados e taxa', …)
test('csv: BOM, separador ;, "1.234,56" vira "1234,56", campo com ; ou aspas vai entre aspas', …)
test('periodoDoMes(2026, 2) = 2026-02-01..2026-02-28; rotuloPeriodo', …)
test('numerosInicio conta aprovados no mês pela dataAprovacao (pedido sem aprovado_em)', …)   // em tests/status-regras.test.ts
```

- [ ] **Step 2:** `npx vitest run tests/relatorios-regras.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** implementar `src/shared/relatorios.ts`; trocar em `numerosInicio` a data de aprovação por `dataAprovacao`.
- [ ] **Step 4:** `npm test` → PASS; `npm run typecheck` limpo.
- [ ] **Step 5:** commit `feat: regras dos relatórios`.

---

### Task 2: Repositório — dados do relatório, datas no orçamento, logo

**Files:** Modify `src/main/db/repositorio.ts`, `src/shared/api.ts`, `src/shared/orcamento.ts` (tipo), `src/renderer/src/telas/Orcamento.tsx` (deixa de buscar `entregueEm` via `listarOrcamentos`). Create `tests/relatorios-banco.test.ts`.

**Interfaces — Consumes:** `DadosRelatorio`, `Periodo` (Task 1).

**Interfaces — Produces:**

```ts
// Orcamento ganha (só leitura; não gravados por salvarOrcamento):
//   aprovadoEm?: string | null; entregueEm?: string | null; canceladoEm?: string | null; ultimoEnvio?: string | null
dadosRelatorio(p: Periodo): DadosRelatorio      // aprovados: status producao/entregue e dataAprovacao no período (filtrar em JS após SELECT por status)
lerLogo(): string | null                        // data URL (chave de config 'logo')
salvarLogo(dataUrl: string | null): void        // aceita só data:image/png ou data:image/jpeg; até 2 MB; null volta ao logo embutido
```

- `METODOS_REPO` += `dadosRelatorio`, `lerLogo`, `salvarLogo`; `METODOS_LEITURA` += `dadosRelatorio`, `lerLogo`.
- `fornecedorDoMaterial`: `material_preco` com `padrao = 1` → nome do fornecedor; material sem fornecedor fica fora do mapa.
- `categoriaDoItem`: categoria atual do produto (`entrada.produtoId`), `null` para item livre.
- `salvarOrcamento`: o UPDATE **não grava** `status` (o INSERT continua gravando `'aguardando'`).
- Sem migração nova: a logo é uma chave na tabela `config`.

- [ ] **Step 1: testes** em `tests/relatorios-banco.test.ts`:

```ts
test('dadosRelatorio traz só producao/entregue aprovados no período, com orçados criados no período', …)
test('pedido sem aprovado_em (dado antigo) entra pela entregue_em/data', …)
test('fornecedorDoMaterial usa o preço padrão atual; categoriaDoItem null para item livre', …)
test('lerOrcamento devolve aprovadoEm/entregueEm/canceladoEm/ultimoEnvio', …)
test('salvarOrcamento não altera o status gravado', …)   // mudarStatus para producao, depois salvar com status 'aguardando' no objeto → continua producao
test('salvarLogo recusa tipo que não seja png/jpeg e acima de 2 MB; null limpa', …)
test('salvarConfigOrcamento com proximaOs menor mantém o atual', …)   // regra já existente, agora com teste
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar; ajustar o editor para ler `entregueEm` do próprio orçamento. **Step 4:** `npm test` → PASS (incluindo `tests/ui/status.test.tsx`). **Step 5:** commit `feat: dados do relatório e datas no orçamento`.

---

### Task 3: Configuração local, abertura segura e backup (main, sem UI)

**Files:** Create `src/main/local.ts`, `src/main/backup.ts`, `tests/backup.test.ts`. Modify `src/main/db/abrir.ts`, `src/main/db/migracoes.ts` (exportar `VERSAO_ATUAL = MIGRACOES.length`).

**Interfaces — Produces:**

```ts
// local.ts — arquivo JSON em userData; nunca no banco
export interface ConfigLocal { caminhoBanco: string | null; pastaBackup: string | null; backupAutomatico: boolean }
export function lerConfigLocal(pastaUserData: string): ConfigLocal          // arquivo ausente ou inválido → { null, null, false }
export function gravarConfigLocal(pastaUserData: string, c: ConfigLocal): void   // grava em .tmp e renomeia
export function caminhoPadraoBanco(pastaUserData: string): string          // join(userData, 'jr-orcamentos.db')
export function pastaBackupPadrao(documentos: string): string              // join(documentos, 'Backups JR')

// abrir.ts
export type MotivoErroBanco = 'inacessivel' | 'invalido' | 'versaoNova'
export class ErroBanco extends Error { motivo: MotivoErroBanco; caminho: string }
export interface OpcoesAbrir { criar?: boolean; antesDeMigrar?: (db: Database.Database) => void; seed?: SeedJson }
export function abrirBanco(caminho: string, opcoes?: OpcoesAbrir): Database.Database
//   ':memory:' continua aceito (testes). Sem criar e arquivo inexistente → ErroBanco('inacessivel'), sem criar nada
//   (abrir com { fileMustExist: true }). Arquivo que não é banco do programa → 'invalido'.
//   user_version > VERSAO_ATUAL → 'versaoNova' (fecha a conexão antes de lançar).
//   0 < user_version < VERSAO_ATUAL → chama antesDeMigrar(db) antes de migrar; se lançar, não migra e propaga.

// backup.ts
export type TipoBackup = 'auto' | 'manual' | 'antes-de-restaurar' | 'antes-de-atualizar'
export function nomeBackup(agora: Date, tipo: TipoBackup): string
//   'jr-orcamentos 2026-10-27 0802.db' (auto); 'jr-orcamentos 2026-10-27 0802 manual.db';
//   'jr-orcamentos 2026-10-27 0802 antes-de-restaurar.db'; '… antes-de-atualizar.db'
export async function fazerBackup(db: Database.Database, pasta: string, tipo: TipoBackup, agora?: Date): Promise<string>  // cria a pasta; usa db.backup()
export function backupSincrono(db: Database.Database, pasta: string, tipo: TipoBackup, agora?: Date): string            // VACUUM INTO, para antesDeMigrar
export function limparAutomaticos(pasta: string, manter?: number): void   // só os 'auto'; mantém os 30 mais novos
export function temAutomaticoDoDia(pasta: string, hoje: string): boolean
export function ultimoBackup(pasta: string): { arquivo: string; quando: Date } | null
export function validarBancoDoPrograma(caminho: string): void           // lança ErroBanco('invalido'|'versaoNova'); abre readonly
export async function criarBancoNovo(dbAtual: Database.Database, destino: string): Promise<void>
//   destino não pode existir (senão lança "Já existe um banco nesta pasta"). Cópia via db.backup(destino); no novo:
//   DELETE FROM orcamento; DELETE FROM cliente; proximaOs = 1 (gravação direta da chave, fora da regra "só aumenta"); VACUUM.
//   O banco atual não é alterado. Anexos não são copiados.
export async function restaurar(dbAtual: Database.Database, caminhoBanco: string, arquivoBackup: string, pastaBackup: string): Promise<void>
//   1) validar; 2) backup 'antes-de-restaurar'; 3) guardar proximaOs atual; 4) copiar o backup para o banco
//   (conexão de destino = dbAtual, via backup do arquivo de origem para dbAtual, ou fechar e copiar);
//   5) abrir/migrar; 6) proximaOs = max(do backup, guardado) via salvarConfigOrcamento.
```

- [ ] **Step 1: testes** em `tests/backup.test.ts` (pastas temporárias com `mkdtempSync`):

```ts
test('abrirBanco sem criar num caminho inexistente lança inacessivel e não cria arquivo', …)
test('abrirBanco com criar cria e semeia', …)
test('abrirBanco num arquivo qualquer (texto) lança invalido', …)
test('abrirBanco com user_version maior que o atual lança versaoNova e não altera o arquivo', …)
test('banco v3 com dados: antesDeMigrar roda antes e o backup tem user_version 3', …)
test('antesDeMigrar que lança impede a migração (continua v3)', …)
test('fazerBackup gera cópia consistente com o nome do tipo', …)
test('limparAutomaticos mantém os 30 automáticos mais novos e não apaga manual/antes-de', …)
test('temAutomaticoDoDia e ultimoBackup', …)
test('restaurar: cria antes-de-restaurar, traz os dados do backup, migra backup v3 e mantém proximaOs = maior', …)
test('criarBancoNovo: leva materiais, preços, histórico, empresa, logo e config; zero orçamentos e clientes; próxima OS = 1; banco atual intacto', …)
test('criarBancoNovo num destino que já existe lança e não sobrescreve', …)
test('config local: ausente → padrão; grava e lê de volta', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. Ajustar chamadas existentes de `abrirBanco(caminho, seed)` nos testes para `abrirBanco(caminho, { criar: true, seed })` onde o arquivo ainda não existe. **Step 4:** `npm test` → PASS. **Step 5:** commit `feat: banco local, abertura segura e backup`.

---

### Task 4: Main — banco escolhido, tela de banco indisponível, backup automático

**Files:** Modify `src/main/index.ts`, `src/main/sistema.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/renderer/src/main.tsx` (ou `App.tsx`). Create `src/renderer/src/telas/BancoIndisponivel.tsx`, `tests/ui/banco-indisponivel.test.tsx`; testes de `sistema` em `tests/sistema.test.ts`.

**Interfaces — Consumes:** Task 3 inteira.

**Interfaces — Produces** (`SistemaApi` += ; todos `Promise<Resposta<…>>` salvo indicado):

```ts
estadoBanco(): Promise<Resposta<{ aberto: true; caminho: string } | { aberto: false; caminho: string; motivo: MotivoErroBanco; mensagem: string }>>
tentarDeNovo(): Promise<Resposta<void>>                        // app.relaunch(); app.exit(0)
escolherBanco(): Promise<Resposta<string | null>>             // diálogo .db → validarBancoDoPrograma → grava local → relaunch; null = cancelou
criarBanco(): Promise<Resposta<string | null>>                // escolhe pasta → criarBancoNovo(db, join(pasta,'jr-orcamentos.db')) → grava local → relaunch; null = cancelou
infoBanco(): Promise<Resposta<{ caminho: string; pastaBackup: string; backupAutomatico: boolean; ultimoBackup: string | null /* ISO */ }>>
definirBackup(c: { pastaBackup?: string; backupAutomatico?: boolean }): Promise<Resposta<void>>
escolherPastaBackup(): Promise<Resposta<string | null>>
fazerBackupAgora(): Promise<Resposta<string>>                  // caminho do arquivo
abrirPastaBackup(): Promise<Resposta<void>>
restaurarBackup(): Promise<Resposta<boolean>>                 // diálogo → confirmação nativa (texto do design §7) → restaurar → relaunch; false = cancelou
aoAvisoSistema(cb: (texto: string) => void): () => void       // avisos do main (backup automático falhou)
```

Comportamento (design §6–§7, §12):
- `iniciar()`: lê `ConfigLocal`; caminho = `caminhoBanco ?? caminhoPadraoBanco(userData)`; **criar só** quando for o caminho padrão e não houver configuração (primeira execução, compatível com quem já usa). `antesDeMigrar` = `backupSincrono` na pasta de backup (ou na pasta do banco). Se `abrirBanco` lançar `ErroBanco`, **ainda cria a janela**: os canais `repo:*` respondem `{ok:false, erro: 'Banco de dados indisponível'}` e o renderer mostra `BancoIndisponivel`.
- Mensagens: inacessivel → "Não foi possível abrir o banco de dados em <caminho>. Verifique se o computador onde ele fica está ligado e na rede."; versaoNova → "Este banco foi atualizado por uma versão mais nova do JR Orçamentos. Instale a versão nova neste computador."; invalido → "O arquivo <caminho> não é um banco do JR Orçamentos."
- Backup automático: se `backupAutomatico`, ao abrir e a cada 60 min: `temAutomaticoDoDia` ? nada : `fazerBackup('auto')` + `limparAutomaticos`. Falha → `aoAvisoSistema` com o motivo; não trava.
- `pastaBanco` dos anexos passa a ser `dirname(caminho escolhido)`.

- [ ] **Step 1: testes:** `sistema.test.ts` (deps falsas): escolherBanco valida e grava local antes de reiniciar; arquivo inválido não grava; criarBanco grava o caminho novo e reinicia, e com pasta que já tem banco devolve o erro sem gravar; restaurarBackup cancelado não toca em nada. `banco-indisponivel.test.tsx`: mostra caminho e mensagem do motivo; "Tentar de novo" chama `tentarDeNovo`; "Escolher outro arquivo…" chama `escolherBanco`.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; abrir o app com `npm run dev` apontando a config local para um caminho inexistente e conferir a tela (print `t4-banco-indisponivel.png`). **Step 5:** commit `feat: banco escolhido por computador e backup automático`.

---

### Task 5: PDF interno e logo do banco nos PDFs

**Files:** Modify `src/main/pdf.ts`, `src/main/sistema.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/renderer/src/main.tsx`, `src/renderer/src/pdf/PdfCliente.tsx`, `src/renderer/src/telas/Orcamento.tsx`. Create `src/renderer/src/pdf/PdfInterno.tsx`, `src/renderer/src/pdf/DetalheItem.tsx` (o quadro de um item, reusado pelo PDF do mês), `src/renderer/src/pdf/pdf-interno.css`, `tests/ui/pdf-interno.test.tsx`.

**Interfaces — Consumes:** `lerLogo`, `lerOrcamento` com datas (Task 2); `resumir`.

**Interfaces — Produces:**

```ts
// pdf.ts
export async function gerarPdf(hash: string): Promise<Buffer>          // gerarPdfCliente(id) passa a ser gerarPdf(`pdf-cliente=${id}`)
// SistemaApi
salvarPdfInterno(orcamentoId: number): Promise<Resposta<string | null>>   // nome sugerido `OS ${os} - interno.pdf`; salva e abre o arquivo
// renderer
export function DetalheItem(props: { item: ItemOrcamento }): React.JSX.Element
export function useLogo(): { src: string; pronto: boolean }               // lerLogo() ?? logo embutido
```

PDF interno (protótipo `e4-pdf-interno.png`): selo "USO INTERNO — não enviar ao cliente"; título "Orçamento nº N · detalhamento"; linha "data · aprovado dd/mm/aaaa · atendente"; por item: linhas de custo (rótulo; "quantidade unidade × R$ unitário" com unitário = custo/quantidade; com encaixe, "X de Y peças na chapa · aproveitamento Z%" a partir de `calculado.encaixe`), "Material", instalação e arte (se > 0), "Mão de obra (lucro)" com `maoDeObraPct`% (preço ajustado à mão: mostrar "preço digitado · equivale a N%"); resumo com total, material, instalação e arte, lucro com % da venda; desconto e ajuste do mínimo como linhas quando existirem. Campo ausente num orçamento antigo → omite a linha de cálculo; nunca recalcula.

- [ ] **Step 1: testes** (`pdf-interno.test.tsx`, API falsa): mostra o selo e as linhas de custo; item com encaixe mostra "4 de 6 peças"; item ajustado à mão mostra o % resultante; resumo bate (total = material + instalação e arte + lucro) num pedido com desconto e mínimo; orçamento sem `encaixe` nas linhas não quebra; chama `pdfPronto` só depois de logo e fontes; PdfCliente usa a logo de `lerLogo` quando houver.
- [ ] **Step 2:** FAIL. **Step 3:** implementar; botão "PDF interno" no editor ao lado de "PDF do cliente", só para orçamento salvo, com o mesmo fluxo (salva antes se houver alterações). **Step 4:** `npm test` → PASS; print `t4-pdf-interno.png` comparado com `e4-pdf-interno.png`. **Step 5:** commit `feat: pdf interno`.

---

### Task 6: Configurações

**Files:** Create `src/renderer/src/telas/Configuracoes.tsx`, `src/renderer/src/estilo/config.css`, `tests/ui/configuracoes.test.tsx`. Modify `src/renderer/src/App.tsx` (tela `config` real; aviso de alterações ao sair, como o editor), `src/renderer/src/main.tsx` (css).

**Interfaces — Consumes:** `lerEmpresa/salvarEmpresa`, `lerCondicoes/salvarCondicoes`, `lerConfig/salvarConfig`, `lerConfigOrcamento/salvarConfigOrcamento`, `lerLogo/salvarLogo` (Task 2); `infoBanco`, `escolherBanco`, `criarBanco`, `definirBackup`, `escolherPastaBackup`, `fazerBackupAgora`, `abrirPastaBackup`, `restaurarBackup` (Task 4).

Igual a `e4-config-empresa.png` / `e4-config-banco.png`. Abas: **Empresa e PDF** (logo: escolher PNG/JPG pelo `<input type=file>` → data URL → `salvarLogo`; "Usar o logo padrão"; nome, CNPJ, WhatsApp, e-mail, endereço, chave PIX, titular; condições uma por linha, linhas vazias descartadas), **Orçamento** (valor mínimo e passo de arredondamento em R$; validade em dias; formas de pagamento uma por linha; modelo de prazo; dias para "parado"; número da próxima OS — menor que o atual → erro "O número da próxima OS só pode aumentar (atual: N)." antes de salvar), **Mensagens** (mensagem do WhatsApp e mensagem de retorno, com a lista dos marcadores aceitos pelos modelos existentes), **Banco de dados e backup** (protótipo; "Criar banco novo numa pasta…" confirma antes: "O banco novo leva o cadastro, a empresa e as configurações deste computador, começa sem orçamentos e sem clientes, na OS 001. O programa vai reiniciar."; trocar de banco e restaurar também avisam que o programa vai reiniciar). "Salvar configurações" grava a aba atual; "Descartar" volta ao gravado. Dinheiro digitado em reais é convertido com o parser de dinheiro existente (sem conta na UI).

- [ ] **Step 1: testes:** carrega e salva Empresa (chama `salvarEmpresa`, `salvarCondicoes` sem linhas vazias); logo grande demais mostra o erro do repositório; OS menor recusada sem chamar `salvarConfigOrcamento`; mínimo "R$ 50,00" grava 5000; aba Banco mostra caminho e último backup, "Fazer backup agora" mostra o arquivo criado; falha de carga mostra erro e não formulário vazio; sair da tela com alterações pergunta.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; prints `t4-config-empresa.png` e `t4-config-banco.png` comparados com os protótipos. **Step 5:** commit `feat: configurações`.

---

### Task 7: Relatórios, PDF do mês, imprimir e Excel

**Files:** Create `src/renderer/src/telas/Relatorios.tsx`, `src/renderer/src/estilo/relatorios.css`, `src/renderer/src/pdf/PdfMes.tsx`, `src/renderer/src/pdf/PdfRelatorio.tsx`, `tests/ui/relatorios.test.tsx`. Modify `App.tsx` (tela Relatórios), `main.tsx` (rotas), `src/main/sistema.ts`, `src/preload/index.ts`, `src/shared/api.ts`. Mover `OpcoesAbrir` e `CLASSE_ST` para `src/renderer/src/comum.ts` se a tela precisar deles.

**Interfaces — Consumes:** `montarRelatorio`, `csvRelatorio`, `periodoDoMes`, `rotuloPeriodo` (Task 1); `dadosRelatorio` (Task 2); `gerarPdf(hash)`, `DetalheItem`, `useLogo` (Task 5).

**Interfaces — Produces** (`SistemaApi` +=):

```ts
salvarPdfMes(p: Periodo): Promise<Resposta<string | null>>        // rota #pdf-mes=<de>,<ate>; nome `Controle JR ${AAAA-MM}.pdf` (ou `Controle JR <de> a <ate>.pdf`); salva e abre
salvarPdfRelatorio(p: Periodo): Promise<Resposta<string | null>>  // rota #pdf-relatorio=<de>,<ate>; `Relatório JR ….pdf`; salva e abre
salvarCsv(p: Periodo): Promise<Resposta<string | null>>          // `Relatório JR ….csv`; conteúdo = csvRelatorio(montarRelatorio(dadosRelatorio(p)))
```

Tela igual a `e4-relatorios.png`: período (mês atual por padrão; meses anteriores; "Personalizado" com de/até); os 4 números; quadros fornecedor (barras), serviços, clientes, atendentes; lista de pedidos com filtros Todos/Em produção/Entregues, linha clica abre o orçamento. Recarrega ao entrar e ao trocar o período; falha → erro sem quadros. PDF do mês igual a `e4-pdf-mes.png`: página 1 com totais, pedidos e fornecedores; depois uma seção por pedido com `DetalheItem` (quebra de página por pedido); rodapé "Gerado em dd/mm/aaaa HH:mm por <atendente lembrado>". PDF do relatório: os mesmos quadros da tela em A4.

- [ ] **Step 1: testes:** números e quadros a partir de `dadosRelatorio` falso; trocar o período chama `dadosRelatorio` com o novo `Periodo`; filtro Em produção; clique na linha abre o orçamento; botões chamam `salvarPdfMes`/`salvarPdfRelatorio`/`salvarCsv` com o período e travam clique duplo; falha de carga mostra erro e nenhum quadro; PdfMes mostra a linha de total igual à soma e um `DetalheItem` por item.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; prints `t4-relatorios.png` e `t4-pdf-mes.png` comparados com os protótipos. **Step 5:** commit `feat: relatórios e pdf do mês`.

---

### Task 8: OS com três dígitos

**Files:** Modify `src/shared/orcamento.ts` (`formatarOs`; `nomeArquivoPdf`, `mensagemWhatsapp`, `mensagemRetorno` passam a usá-lo), todas as telas e PDFs que mostram a OS (`grep -rn "\.os\b" src/renderer src/shared src/main/sistema.ts`), a busca de orçamentos. Testes nos arquivos existentes de cada parte.

**Interfaces — Produces:**

```ts
export function formatarOs(os: number): string   // 1 → "001", 42 → "042", 999 → "999", 1000 → "1000"
```

Design §5.5: a OS aparece com no mínimo 3 dígitos em todo lugar (telas, listas, Início, Clientes, Relatórios, PDF do cliente, PDF interno, PDF do mês, CSV, nomes de arquivo `OS 001 …`, marcador `{os}` das mensagens). No banco continua inteiro. A busca por "1" ou "001" acha a OS 1.

- [ ] **Step 1: testes:** `formatarOs` com 1, 42, 999 e 1000; `nomeArquivoPdf` e `mensagemRetorno` com OS 7 mostram "007"; telas existentes (`orcamento`, `status`, `inicio`, `clientes`, `relatorios`) ajustadas para esperar o formato novo; busca "001" na lista de orçamentos acha a OS 1.
- [ ] **Step 2:** FAIL. **Step 3:** implementar trocando cada exibição de `os` por `formatarOs(os)`. **Step 4:** `npm test` → PASS. **Step 5:** commit `feat: os com três dígitos`.

---

### Task 9: Instalador e README

**Files:** Create `electron-builder.yml`, `build/icon.ico` (gerado a partir de `Logo JR.png`, 256×256), `README.md`. Modify `package.json` (`"version": "1.0.0"`, `"productName": "JR Orçamentos"`, script `"instalador": "electron-vite build && electron-builder --win nsis"`, devDependency `electron-builder`).

`electron-builder.yml`: `appId: br.com.jrcomunicacao.orcamentos`; `productName: JR Orçamentos`; `files: [out/**, package.json]`; `asarUnpack: ['**/node_modules/better-sqlite3/**']`; `win.target: nsis`, `win.icon: build/icon.ico`; `nsis: { oneClick: false, allowToChangeInstallationDirectory: true, createDesktopShortcut: always, createStartMenuShortcut: true, shortcutName: JR Orçamentos }`. O binário nativo do better-sqlite3 precisa ser o da versão do Electron (`npmRebuild` do electron-builder ou `@electron/rebuild`).

README em português (design §8): instalar (aviso do SmartScreen: "Mais informações → Executar assim mesmo"); **criar a pasta compartilhada** no computador do Josevaldo (pasta `JR-Dados`, Propriedades → Compartilhamento → Compartilhamento avançado → permissões de leitura e alteração para os usuários dos outros 2 computadores) e apontar cada computador em Configurações → Banco de dados e backup; no computador do Josevaldo, "Criar banco novo numa pasta…" escolhendo a pasta compartilhada (leva o cadastro e as configurações, começa sem orçamentos e clientes, na OS 001); nos outros 2, "Escolher arquivo existente…" apontando para `\\<computador do Josevaldo>\JR-Dados\jr-orcamentos.db`; ligar o backup automático **só** no computador do Josevaldo; fazer backup e restaurar; atualizar (instalar o `.exe` novo por cima nos 3 computadores, começando pelo do Josevaldo; os dados não são apagados; backup antes de atualizar o banco); o que fazer com "Banco de dados inacessível" e com "versão mais nova".

- [ ] **Step 1:** `npm i -D electron-builder`; criar a configuração e o ícone.
- [ ] **Step 2:** `npm run instalador` → gera `dist/JR Orçamentos Setup 1.0.0.exe` sem erro.
- [ ] **Step 3:** instalar o `.exe` nesta máquina, abrir pelo atalho, conferir que abre, cria um orçamento e salva o PDF do cliente (o better-sqlite3 carrega fora do `asar`); desinstalar e conferir que `%APPDATA%\JR Orçamentos` (dados e config local) continua lá. Anotar o resultado no relatório da tarefa.
- [ ] **Step 4:** README escrito; `npm test` → PASS (nada quebrou).
- [ ] **Step 5:** commit `feat: instalador e readme` (sem `dist/`; incluir `dist/` no `.gitignore`).

---

## Ao terminar a Etapa 4

Mostrar os prints `t4-*.png`, o caminho do instalador e como testar no app real: escolher/criar o banco numa pasta, desligar o acesso e ver a tela de banco indisponível; backup agora, restaurar; relatórios do mês e o PDF do mês; PDF interno de um orçamento com desconto; Configurações (logo, OS); instalar pelo `.exe`.
