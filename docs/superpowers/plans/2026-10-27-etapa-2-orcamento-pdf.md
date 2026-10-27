# Etapa 2 — Orçamento, PDF do cliente e WhatsApp: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O atendente monta um orçamento completo (cliente, itens pela janela "Adicione um produto", condições), salva com OS que nunca se repete, gera o PDF do cliente no estilo B e abre o WhatsApp com a mensagem pronta.

**Architecture:** Regras puras do orçamento (resumo, lucro, link do WhatsApp, nome do PDF, recalcular) ficam em `src/shared/orcamento.ts`, usando o motor existente. O main ganha tabelas `cliente` e `orcamento` (migração v2), com OS gerada dentro da transação IMMEDIATE e controle de `versao` contra gravação simultânea. Cada item guarda **cópia congelada** de `ItemEntrada` + `ItemCalculado`. O PDF é a própria tela React `PdfCliente` renderizada numa janela oculta e impressa com `webContents.printToPDF`.

**Tech Stack:** Electron 45, electron-vite, React 19 + TS, better-sqlite3 13, Vitest 5 + Testing Library, lucide-react. Sem novas dependências.

**Spec:** `docs/especificacao-sistema-orcamento.md` (seções 4.6, 4.10, 7, 8.2 itens 2–4, 8.3) + `prompt-sistema-orcamento-jr.md` (seções "Orçamento", "PDF", "Janela Adicionar produto").
**Referência visual aprovada pelo dono (obrigatória):** `.superpowers/prototipo/principal.png` (tela de orçamento), `.superpowers/prototipo/adicionar.png` (janela), e o card **B** de `.superpowers/brainstorm/1936-1793110255/content/pdf-estilo.html` (PDF). Fontes HTML/CSS dos protótipos na mesma pasta podem ser portadas.

**Fora desta etapa:** botões de status Aprovado/Entregue, tela de Clientes com histórico, orçamentos parados, aviso de validade ao abrir (Etapa 3); PDF interno, relatórios, backup, escolha do local do banco, instalador (Etapa 4).

## Global Constraints

- Tudo em pt-BR; valores `R$ 1.234,56`; datas `dd/mm/aaaa`. Dinheiro em centavos inteiros.
- Nenhum valor de negócio no código: valores iniciais novos vão em `seed/cadastro-inicial.json` (chave nova `configOrcamento`) e são gravados no banco; editáveis depois.
- Todo preço passa pelo motor compartilhado (`@shared/motor/item` `calcularItem`, `@shared/motor/orcamento` `calcularTotais`). Nenhuma conta de preço na UI.
- Toda gravação no banco via `escrever(...)` (transação IMMEDIATE). Erros chegam ao renderer como `Resposta` `{ok:false, erro}`; o renderer usa `chamar`/`tentar` (nunca rejeição não tratada).
- Visual estilo B igual aos protótipos aprovados (tokens já em `src/renderer/src/estilo/tokens.css`). Lucro/custo **nunca** aparecem no PDF do cliente.
- Telas novas: tirar print com Playwright (`playwright-core` em `C:\Users\Admin\AppData\Local\Temp\claude\C--Users-Admin-Documents-Or-amento-JR-Comunica--o\552444ee-d114-459d-a6fd-7faed2c3982b\scratchpad\pw`, `chromium.launch({channel:'msedge'})`, `window.api` falso com dados do seed) e salvar em `.superpowers/prototipo/t2-*.png` para conferência.

## Review Focus

1. **Dois computadores salvando** o mesmo orçamento → o segundo recebe "Este orçamento foi alterado em outro computador. Reabra para ver a versão atual." e nada é sobrescrito; dois orçamentos novos salvos ao mesmo tempo → OS diferentes e consecutivas. *Teste na Task 2.*
2. **Item inválido** (total `null`) não entra no orçamento, e orçamento sem itens não gera PDF; o botão explica o porquê. *Testes nas Tasks 4 e 5.*
3. **Telefone em qualquer formato** (`(67) 99812-4410`, `67998124410`, `+55 67 99812-4410`, `998124410` sem DDD) → link `https://wa.me/5567998124410…`; sem DDD ou vazio → `null` e o botão avisa "Informe o WhatsApp do cliente com DDD". *Teste na Task 1.*
4. **Nome de cliente com caracteres proibidos** em nome de arquivo (`Grupo É os Guri/Pai: "VIP"`) → `Orcamento-981-Grupo-E-os-Guri-Pai-VIP.pdf`. *Teste na Task 1.*
5. **Produto ou material alterado/desativado depois de salvar** → reabrir o orçamento mostra exatamente os valores salvos; só "Recalcular com custos atuais" muda, e mostra a diferença antes. *Testes nas Tasks 1 e 2.*

---

## Mapa de arquivos

```
seed/cadastro-inicial.json              + configOrcamento
src/shared/orcamento.ts                 tipos e regras puras do orçamento
src/shared/api.ts                       + métodos de repo novos; tipo SistemaApi
src/main/db/migracoes.ts                + v2 (cliente, orcamento)
src/main/db/abrir.ts                    + completar configOrcamento ausente a partir do seed
src/main/db/repositorio.ts              + clientes, orçamentos, configOrcamento
src/main/sistema.ts                     PDF, anexos, abrir link/arquivo (só main)
src/main/index.ts, src/preload/index.ts + window.sistema
src/renderer/src/main.tsx               rota oculta #pdf-cliente=<id>
src/renderer/src/telas/Orcamentos.tsx   lista
src/renderer/src/telas/Orcamento.tsx    editor (tela principal aprovada)
src/renderer/src/componentes/AdicionarProduto.tsx  janela aprovada
src/renderer/src/pdf/PdfCliente.tsx (+ pdf.css)
tests/orcamento-regras.test.ts, tests/orcamento-banco.test.ts, tests/sistema.test.ts,
tests/ui/adicionar-produto.test.tsx, tests/ui/orcamento.test.tsx, tests/ui/pdf-cliente.test.tsx
```

---

### Task 1: Regras puras do orçamento

**Files:** Create `src/shared/orcamento.ts`, `tests/orcamento-regras.test.ts`. Modify `seed/cadastro-inicial.json` (+ `configOrcamento`), `src/shared/seed.ts` (tipo).

**Interfaces — Produces:**

```ts
export interface Cliente { id: number | null; nome: string; documento: string; telefone: string; rua: string; numero: string; bairro: string; cidade: string }
export type OrigemItem = 'terceirizado' | 'propria' | 'livre'
export interface ItemOrcamento {
  chave: string                       // id local estável (crypto.randomUUID)
  entrada: ItemEntrada; calculado: ItemCalculado     // cópia congelada
  produtoNome: string | null; origem: OrigemItem
  descricao: string                   // começa = calculado.descricao; editável
  ocultarUnitario: boolean
}
export type StatusOrcamento = 'aguardando' | 'producao' | 'entregue' | 'cancelado'
export interface Orcamento {
  id: number | null; os: number | null; data: string /* AAAA-MM-DD */; cliente: Cliente; atendente: string
  status: StatusOrcamento; itens: ItemOrcamento[]
  desconto: OpcoesTotais['desconto']; aplicarMinimo: boolean; entradaPct: number
  prazo: string; validadeDias: number; pagamento: string[]; observacoes: string; anexo: string | null
  versao: number
}
export interface ConfigOrcamento { proximaOs: number; validadeDias: number; formasPagamento: string[]; modeloPrazo: string; mensagemWhatsapp: string }
export interface Resumo extends Totais { lucro: Centavos; itensValidos: number }
export interface Diferenca { chave: string; descricao: string; antes: Centavos | null; depois: Centavos | null }

orcamentoVazio(cfg: ConfigOrcamento, atendente: string, hoje: string): Orcamento
itemDoCalculo(entrada: ItemEntrada, calculado: ItemCalculado, produto: Produto | null): ItemOrcamento   // lança Error('Item sem preço válido') se calculado.total === null
resumir(o: Orcamento, config: Config): Resumo
validadeAte(o: Orcamento): string                              // AAAA-MM-DD
prazoPadrao(o: Orcamento, produtos: Produto[], cfg: ConfigOrcamento): string
telefoneWhatsapp(telefone: string): string | null              // só dígitos com 55 + DDD
linkWhatsapp(telefone: string, mensagem: string): string | null
mensagemWhatsapp(modelo: string, o: Orcamento, total: Centavos): string
nomeArquivoPdf(o: Orcamento): string
recalcular(o: Orcamento, cad: Cadastro): { orcamento: Orcamento; diferencas: Diferenca[] }
formatarData(iso: string): string                              // dd/mm/aaaa
```

Regras:
- `resumir`: usa `calcularTotais(itens válidos .calculado.total, {desconto, aplicarMinimo, entradaPct}, config)`; `lucro = Σ calculado.maoDeObra − desconto + ajusteMinimo`.
- `prazoPadrao`: `cfg.modeloPrazo` com `{dias}` = maior `prazoDias` entre os produtos dos itens (itens livres ignorados); sem nenhum item de produto → `''`.
- `telefoneWhatsapp`: remove não dígitos; remove `55` inicial só se o resto tiver 10–11 dígitos; exige 10–11 dígitos (DDD + número); retorna `'55' + dígitos`.
- `mensagemWhatsapp`: troca `{cliente}` (primeiro nome do cliente, ou "tudo bem"), `{os}`, `{total}` (`formatarReais`).
- `nomeArquivoPdf`: `Orcamento-<os>-<cliente>.pdf`; cliente sem acentos (NFD), troca `[^A-Za-z0-9]+` por `-`, apara `-`, máx. 40 caracteres; sem nome → `Orcamento-<os>.pdf`.
- `recalcular`: para cada item com `entrada.produtoId !== null` e sem `precoManual`, roda `calcularItem(entrada, cad)`; troca `calculado` (e `descricao` só se o usuário não a editou: `descricao === calculado.descricao` antigo); item livre ou manual fica igual; `diferencas` só com itens cujo total mudou.
- `configOrcamento` no seed: `{ "proximaOs": 981, "validadeDias": 30, "formasPagamento": ["PIX", "Dinheiro", "Cartão de débito", "Cartão de crédito"], "modeloPrazo": "{dias} dias úteis após a confirmação do sinal", "mensagemWhatsapp": "Olá, {cliente}! Segue o orçamento nº {os} da JR Comunicação Visual, no valor de {total}. O PDF vai em anexo. Qualquer dúvida, estou à disposição." }`.

- [ ] **Step 1: testes** (`tests/orcamento-regras.test.ts`, usando `tests/fixtures/cadastro.ts` / seed):

```ts
expect(resumir(orcCamisetas, cfg)).toMatchObject({ total: 248500, entrada: 173950, restante: 74550 })   // 38 MC + 9 ML, 70%
expect(resumir(orcCamisetas, cfg).lucro).toBe(Σ maoDeObra dos dois itens)
expect(() => itemDoCalculo(entrada, { ...calc, total: null }, prod)).toThrow('Item sem preço válido')
expect(telefoneWhatsapp('(67) 99812-4410')).toBe('5567998124410')
expect(telefoneWhatsapp('+55 67 99812-4410')).toBe('5567998124410')
expect(telefoneWhatsapp('67998124410')).toBe('5567998124410')
expect(telefoneWhatsapp('998124410')).toBeNull()
expect(telefoneWhatsapp('')).toBeNull()
expect(linkWhatsapp('(67) 99812-4410', 'Olá & até')).toBe('https://wa.me/5567998124410?text=Ol%C3%A1%20%26%20at%C3%A9')
expect(mensagemWhatsapp('Olá, {cliente}! OS {os}: {total}', { ...o, os: 981, cliente: { ...c, nome: 'Erika Vilhalva' } }, 58000)).toBe('Olá, Erika! OS 981: R$ 580,00')
expect(nomeArquivoPdf({ ...o, os: 981, cliente: { ...c, nome: 'Grupo É os Guri/Pai: "VIP"' } })).toBe('Orcamento-981-Grupo-E-os-Guri-Pai-VIP.pdf')
expect(validadeAte({ ...o, data: '2026-10-27', validadeDias: 30 })).toBe('2026-11-26')
expect(prazoPadrao(orcComCartao4x0, produtos, cfgSeed)).toBe('5 dias úteis após a confirmação do sinal')
// congelamento: recalcular após subir a lona altera o cavalete e lista a diferença; item manual não muda
const { orcamento, diferencas } = recalcular(orcCavaleteEManual, cadComLona35)
expect(diferencas).toHaveLength(1); expect(diferencas[0].depois!).toBeGreaterThan(diferencas[0].antes!)
expect(orcamento.itens[1]).toEqual(orcCavaleteEManual.itens[1])
expect(formatarData('2026-10-27')).toBe('27/10/2026')
```

- [ ] **Step 2:** rodar `npm test -- tests/orcamento-regras.test.ts` → FAIL (módulo inexistente).
- [ ] **Step 3:** implementar `src/shared/orcamento.ts`; adicionar `configOrcamento` ao seed e `configOrcamento: ConfigOrcamento` em `SeedJson`.
- [ ] **Step 4:** `npm test` → PASS (gabaritos continuam verdes).
- [ ] **Step 5:** commit `feat: regras do orçamento`.

---

### Task 2: Banco — clientes e orçamentos

**Files:** Modify `src/main/db/migracoes.ts` (v2), `src/main/db/abrir.ts`, `src/main/db/repositorio.ts`, `src/shared/api.ts` (`METODOS_REPO` + `METODOS_LEITURA`). Create `tests/orcamento-banco.test.ts`.

**Interfaces — Consumes:** Task 1 tipos e `resumir`. **Produces** (métodos públicos do `Repositorio`, todos expostos via `METODOS_REPO`):

```ts
buscarClientes(texto: string): Cliente[]                    // até 20, por nome/telefone/documento com normalizarBusca; '' → 20 mais recentes
salvarCliente(c: Cliente): number
lerConfigOrcamento(): ConfigOrcamento
salvarConfigOrcamento(c: ConfigOrcamento): void
salvarOrcamento(o: Orcamento): { id: number; os: number; versao: number }
lerOrcamento(id: number): Orcamento
listarOrcamentos(): ItemListaOrcamento[]                    // { id, os, data, clienteNome, atendente, status, total } mais recentes primeiro
duplicarOrcamento(id: number): number                       // novo id
```

`ItemListaOrcamento` é exportado de `src/shared/orcamento.ts` (adicione lá).

Esquema v2:
```sql
CREATE TABLE cliente (id INTEGER PRIMARY KEY, nome TEXT NOT NULL, documento TEXT NOT NULL DEFAULT '', telefone TEXT NOT NULL DEFAULT '',
  rua TEXT NOT NULL DEFAULT '', numero TEXT NOT NULL DEFAULT '', bairro TEXT NOT NULL DEFAULT '', cidade TEXT NOT NULL DEFAULT '', atualizado_em TEXT NOT NULL);
CREATE TABLE orcamento (id INTEGER PRIMARY KEY, os INTEGER NOT NULL UNIQUE, data TEXT NOT NULL, cliente_id INTEGER REFERENCES cliente(id),
  cliente_json TEXT NOT NULL, atendente TEXT NOT NULL, status TEXT NOT NULL, dados_json TEXT NOT NULL, total INTEGER NOT NULL,
  versao INTEGER NOT NULL, criado_em TEXT NOT NULL, atualizado_em TEXT NOT NULL);
CREATE INDEX ix_orcamento_data ON orcamento(data);
```
- `dados_json` guarda `{ itens, desconto, aplicarMinimo, entradaPct, prazo, validadeDias, pagamento, observacoes, anexo }`; `cliente_json` guarda o `Cliente` como estava no orçamento.
- `abrirBanco`: depois de migrar, se a chave `configOrcamento` não existir em `config`, gravar a do seed (bancos já criados na Etapa 1 recebem os valores iniciais).
- `salvarOrcamento`, tudo numa transação `escrever`:
  - cliente: se `nome` não vazio, `salvarCliente` (insere se `id null`, senão atualiza) e usa o id; o `Orcamento` retornado por `lerOrcamento` traz o id.
  - novo (`id null`): `os = configOrcamento.proximaOs`; grava `proximaOs + 1`; `versao = 1`.
  - existente: `UPDATE … SET …, versao = versao + 1 WHERE id = ? AND versao = ?`; 0 linhas → `throw new Error('Este orçamento foi alterado em outro computador. Reabra para ver a versão atual.')`.
  - `total` = `resumir(o, lerConfig()).total`.
- `duplicarOrcamento`: copia com `id null`, `os null`, `data` = hoje, `status 'aguardando'`, `versao 0` e salva (nova OS). Itens mantêm a cópia congelada.

- [ ] **Step 1: testes** (arquivo temporário, como `tests/banco.test.ts`):

```ts
test('OS sequencial a partir de configOrcamento.proximaOs', …)          // 981, 982
test('duas conexões criando orçamentos alternados nunca repetem OS', …) // 2 Repositorio, 10 cada → 20 OS distintas e consecutivas
test('conflito de versão', () => { const a = repoA.lerOrcamento(id), b = repoB.lerOrcamento(id)
  repoA.salvarOrcamento({ ...a, observacoes: 'A' }); expect(() => repoB.salvarOrcamento({ ...b, observacoes: 'B' })).toThrow(/alterado em outro computador/) })
test('congelado: mudar custo da lona e desativar o produto não altera o orçamento lido', …)
test('cliente cadastrado na hora fica pesquisável sem acento', …)      // 'Érika' ← buscarClientes('erika')
test('duplicar gera nova OS, data de hoje e status aguardando', …)
test('banco da Etapa 1 recebe configOrcamento do seed ao abrir', …)
test('listarOrcamentos traz total e nome do cliente, mais recente primeiro', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS. **Step 5:** commit `feat: clientes e orçamentos no banco`.

---

### Task 3: Sistema no main — PDF, WhatsApp e anexos

**Files:** Create `src/main/sistema.ts`, `tests/sistema.test.ts`. Modify `src/main/index.ts`, `src/preload/index.ts`, `src/shared/api.ts` (tipo `SistemaApi`), `src/renderer/src/api.d.ts` (`window.sistema`).

**Interfaces — Produces:**

```ts
export interface SistemaApi {
  salvarPdfCliente(orcamentoId: number): Promise<Resposta<string | null>>   // caminho salvo; null = cancelou
  abrirWhatsapp(url: string): Promise<Resposta<void>>                       // só aceita https://wa.me/
  escolherAnexo(): Promise<Resposta<string | null>>                          // caminho relativo à pasta do banco
  abrirArquivo(caminho: string): Promise<Resposta<void>>                     // relativo à pasta do banco ou absoluto de PDF salvo
  pdfPronto(): void                                                          // usado só pela janela oculta do PDF
}
export function registrarSistema(deps: DepsSistema, handle: Handle): void   // em src/main/sistema.ts; testável
export interface DepsSistema {
  pastaBanco: string
  repo: Repositorio
  gerarPdf(orcamentoId: number): Promise<Buffer>                     // janela oculta + printToPDF
  perguntarOndeSalvar(nomeSugerido: string): Promise<string | null>  // dialog.showSaveDialog
  escolherArquivo(): Promise<string | null>                          // dialog.showOpenDialog
  abrirUrl(url: string): Promise<void>                               // shell.openExternal
  abrirCaminho(caminho: string): Promise<void>                       // shell.openPath
}
```

Regras:
- Canais `sistema:<metodo>`; resposta no mesmo formato `Resposta`.
- `salvarPdfCliente`: lê o orçamento, sugere `nomeArquivoPdf` na pasta Documentos, grava o Buffer e devolve o caminho.
- `gerarPdf` real (em `index.ts`): `new BrowserWindow({ show: false, webPreferences: mesmo preload })`; carrega o renderer com o hash `#pdf-cliente=<id>`; espera `sistema:pdfPronto` desse `webContents` (máx. 15 s, senão erro "Não foi possível montar o PDF"); `printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' } })`; fecha a janela.
- `abrirWhatsapp`: rejeita (erro) qualquer URL que não comece com `https://wa.me/`.
- `escolherAnexo`: copia o arquivo para `<pastaBanco>/anexos/<AAAAMMDD-HHmmss>-<nome original>` e devolve `anexos/<…>` (fica junto do banco, visível em todos os computadores).
- `abrirArquivo`: caminho relativo é resolvido contra `pastaBanco`; recusa caminhos que saiam de `pastaBanco` com `..`, a não ser que terminem em `.pdf` e sejam absolutos (PDF salvo pelo usuário).

- [ ] **Step 1: testes** com `DepsSistema` falso e `handle` falso:

```ts
test('salvar PDF grava o buffer no caminho escolhido com nome sugerido', …)   // perguntarOndeSalvar recebe /Orcamento-981-Erika-Vilhalva\.pdf$/
test('cancelar o diálogo devolve null', …)
test('WhatsApp recusa URL que não é wa.me', async () => expect(await h('sistema:abrirWhatsapp')('https://evil.com')).toMatchObject({ ok: false }))
test('anexo é copiado para pastaBanco/anexos e o caminho é relativo', …)
test('abrirArquivo recusa ../ fora da pasta do banco', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar `sistema.ts`, ligar em `index.ts` com as dependências reais e expor `window.sistema` no preload (lista fixa de métodos). **Step 4:** `npm test`, `npm run typecheck`, `npm run build` → OK. **Step 5:** commit `feat: pdf, whatsapp e anexos no main`.

---

### Task 4: Janela "Adicione um produto ao orçamento"

**Files:** Create `src/renderer/src/componentes/AdicionarProduto.tsx`, `src/renderer/src/estilo/adicionar.css`, `tests/ui/adicionar-produto.test.tsx`.

**Interfaces — Consumes:** `FormularioItem`, `EncaixeSvg`, `montarCadastro`, `entradaInicial`, `calcularItem`, `itemDoCalculo`, `Dialogo`. **Produces:**

```tsx
<AdicionarProduto
  aberto={boolean}
  editar={ItemOrcamento | null}          // null = novo; senão abre com o produto e valores do item
  onAdicionar={(item: ItemOrcamento) => void}
  onFechar={() => void} />
```

Layout igual a `adicionar.png`: título "Adicione um produto ao orçamento" + ×; coluna da esquerda com a grade de categorias (de `listarCategorias`, ordem e ícone Lucide pelo nome salvo, 4 colunas) e "★ Ver favoritos" no rodapé; coluna do meio com a busca "Digite o produto que deseja buscar" (sem acento/maiúsculas, filtra ao digitar) e a tabela **Produto | Categoria | ★ | $** (★ chama `alternarFavorito`; **$** = custo base: `R$ x/m²`, `R$ x/un` ou `lote de N: R$ x` a partir do material do 1º componente); coluna da direita com o `FormularioItem` do produto escolhido, o desenho do encaixe e a caixa de preço com **Adicionar ao orçamento** (desabilitado com o motivo quando `total === null`). Link "Item avulso (preço livre)" no rodapé da coluna do meio abre na direita: descrição + quantidade + valor total (`CampoReais`) → `ItemEntrada` com `produtoId null`, `precoManual`.

Teclado: ao abrir, foco na busca; ↑/↓ movem a seleção da lista; Enter na lista escolhe o produto e foca a Quantidade; Enter dentro do formulário com preço válido adiciona; Esc fecha (usa a pilha de diálogos existente).

- [ ] **Step 1: testes** (jsdom, `window.api` falso com o seed):

```ts
test('digitar "cavalete" filtra e Enter escolhe; preço R$ 250,00; Adicionar devolve item congelado', …)
test('clicar na categoria Cartões mostra só cartões', …)
test('★ chama alternarFavorito e "Ver favoritos" lista só favoritos', …)
test('busca sem acento: "cartao" acha "Cartão 4x0"', …)
test('item inválido: apagar a largura desabilita Adicionar e mostra o motivo', …)
test('item avulso: "Arte do logotipo", 1, R$ 80,00 → item livre de 8000', …)
test('editar: abre com o produto e a quantidade do item e devolve a mesma chave', …)
test('Esc fecha', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; print `t2-adicionar.png` (Placa PVC 60×40, 4 un) comparado com `adicionar.png`. **Step 5:** commit `feat: janela adicionar produto`.

---

### Task 5: Tela de orçamento e lista

**Files:** Create `src/renderer/src/telas/Orcamento.tsx`, `src/renderer/src/telas/Orcamentos.tsx`, `src/renderer/src/estilo/orcamento.css`, `tests/ui/orcamento.test.tsx`. Modify `src/renderer/src/App.tsx` (telas `orcamentos` e editor; "Novo orçamento" também em Início).

**Interfaces — Consumes:** Tasks 1–4.

`Orcamento.tsx` igual a `principal.png`:
- Topo: "Novo orçamento" / "Orçamento" + `OS <n>` (ou "OS na hora de salvar") + status; botões **PDF do cliente**, **WhatsApp**, **Salvar** (Ctrl+S).
- Cartão Cliente: data + "válido até", **Nome** com busca (`buscarClientes`, lista ao digitar, escolher preenche tudo; ou continuar digitando = cliente novo), **WhatsApp**, **Atendente** (`listarEquipe`), e "Mais dados" expansível com CPF/CNPJ, rua, número, bairro, cidade.
- Tabela de itens: Qtd | Descrição (editável no lugar; subtítulo com detalhes e selo "com instalação" quando `instalacao > 0`) | Unit. | Total; por linha: olho para **ocultar unitário** (mostra `•••••`), editar (abre a janela com `editar`), remover. Rodapé "+ Adicionar produto F2".
- Cartão Condições: prazo (texto, inicia com `prazoPadrao` e recalcula enquanto o usuário não editar), validade (dias), formas de pagamento (checkboxes de `formasPagamento`), observações, anexo (escolher/abrir/remover via `window.sistema`).
- Resumo (direita): subtotal, desconto (R$ ou %), aviso do mínimo com a chave "Aplicar valor mínimo" quando aplicado, total grande, entrada (% editável, padrão `entradaPadrao`) e "Na retirada", **Lucro estimado** (só na tela), e "Recalcular com custos atuais" (abre diálogo com a lista `Diferenca` e botões Aplicar/Cancelar).
- Salvar: `salvarOrcamento`; trata o conflito mostrando a mensagem do banco; depois de salvo mostra a OS.
- PDF: salva antes se houver alterações; sem itens → aviso "Adicione pelo menos um item"; chama `sistema.salvarPdfCliente(id)`; sucesso → aviso com o botão **Abrir PDF**.
- WhatsApp: `linkWhatsapp(cliente.telefone, mensagemWhatsapp(cfg.mensagemWhatsapp, o, total))`; `null` → aviso "Informe o WhatsApp do cliente com DDD"; senão `sistema.abrirWhatsapp(url)`.
- Sair com alterações não salvas → confirmação.

`Orcamentos.tsx`: tabela OS | Data | Cliente | Atendente | Total | Status, busca por cliente/OS, botões Novo, Abrir, Duplicar.

- [ ] **Step 1: testes** (jsdom, `window.api` e `window.sistema` falsos):

```ts
test('montar orçamento das camisetas: total R$ 2.485,00, entrada 70% R$ 1.739,50, restante R$ 745,50', …)
test('um adesivo de R$ 20 → total R$ 50,00 com aviso; desligar a chave → R$ 20,00', …)
test('desconto 10% aplica antes do mínimo', …)
test('ocultar unitário mostra ••••• na linha', …)
test('Salvar chama salvarOrcamento e mostra a OS 981', …)
test('conflito de versão mostra a mensagem do banco e não perde a edição', …)
test('PDF sem itens avisa e não chama salvarPdfCliente', …)
test('WhatsApp sem DDD avisa; com telefone chama abrirWhatsapp com wa.me', …)
test('F2 abre a janela de adicionar; Ctrl+S salva', …)
test('recalcular mostra a diferença do cavalete e Aplicar troca o total', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; prints `t2-orcamento.png` (mesmos dados do protótipo: Erika Vilhalva, cavalete, 4 placas, 2 adesivos de recorte com instalação) e `t2-lista.png`, comparados com `principal.png`. **Step 5:** commit `feat: tela de orçamento`.

---

### Task 6: PDF do cliente

**Files:** Create `src/renderer/src/pdf/PdfCliente.tsx`, `src/renderer/src/pdf/pdf.css`, `tests/ui/pdf-cliente.test.tsx`. Modify `src/renderer/src/main.tsx` (rota por hash).

**Interfaces — Consumes:** `lerOrcamento`, `lerEmpresa`, `lerCondicoes`, `lerConfig`, `resumir`, `validadeAte`, `formatarData`, logo em `assets/logo-jr.png`. **Produces:** `<PdfCliente orcamentoId={number} onPronto={() => void} />`; `main.tsx` renderiza só ele quando `location.hash` é `#pdf-cliente=<id>` e chama `window.sistema.pdfPronto()` em `onPronto` (depois que o logo carregou).

Layout = card **B** de `pdf-estilo.html`, A4 (`@page { size: A4; margin: 0 }`, conteúdo com 14 mm de margem): logo + dados da empresa (nome, CNPJ, WhatsApp, e-mail, endereço); linha preta; "Orçamento nº 981" + data + "válido até"; cliente (nome, telefone, endereço se houver); tabela Qtd | Descrição | Unit. | Total (unitário oculto = "—"; descrições quebram linha, nada cortado); totais em três blocos (Total com borda, **Entrada N%** preto, Na retirada com borda) + linhas de desconto/valor mínimo quando houver; prazo de entrega; formas de pagamento + **PIX** e titular; observações; condições (`lerCondicoes`); faixa CMYK no rodapé. Muitos itens: a tabela continua na página seguinte e os totais nunca ficam separados do fim da tabela (`break-inside: avoid`). Nada de custo, material, mão de obra ou lucro.

- [ ] **Step 1: testes** (jsdom):

```ts
test('mostra empresa, cliente, itens, total, entrada 70% e restante das camisetas', …)
test('unitário oculto aparece como —', …)
test('mostra PIX 00063409119 e titular, e as 4 condições', …)
test('não contém custo, material, mão de obra nem lucro', () => expect(container.textContent).not.toMatch(/lucro|mão de obra|material|custo/i))
test('valor mínimo aplicado aparece como linha "Valor mínimo do pedido"', …)
test('chama onPronto depois de carregar', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test`, `npm run typecheck`, `npm run build` → OK. Gerar com Playwright (Edge) `t2-pdf.png` (página A4 em 794×1123) a partir de `PdfCliente` com dados falsos do orçamento das camisetas e compará-lo com o card B. **Step 5:** commit `feat: pdf do cliente`.

---

## Ao terminar a Etapa 2

Mostrar ao dono os prints `t2-*.png`, como testar no app real (`npm run dev`): criar orçamento, adicionar com F2, salvar (OS 981), gerar PDF, abrir WhatsApp, duplicar, e "Recalcular" depois de mudar a lona. Próxima etapa: status, clientes com histórico e alertas (Etapa 3).
