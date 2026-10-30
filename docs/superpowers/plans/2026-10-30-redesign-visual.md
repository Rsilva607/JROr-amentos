# Redesign visual das telas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar no app o visual aprovado nos protótipos (todas as 11 telas), sem mudar regras de preço, status ou fluxo de dados.

**Architecture:** Uma base visual compartilhada (tokens novos em `tokens.css`, um CSS `estilo/visual.css` e componentes pequenos em `componentes/Visual.tsx`, com helpers puros em `shared/visual.ts`). Depois, uma tarefa por tela (ou grupo de telas) trocando só a marcação e o CSS daquela tela e acrescentando os poucos dados novos que o protótipo mostra. A prévia do PDF reaproveita a própria página do PDF do cliente.

**Tech Stack:** Electron + React 19 + TypeScript, CSS puro com tokens (`--bg`, `--texto`, `--c`…), lucide-react, better-sqlite3, vitest + Testing Library.

**Spec:** protótipos aprovados em `.superpowers/prototipo/redesign/` — abrir `rodadaN.html?tela=X&v=depois` (e `&tema=escuro`) no Edge; os prints `*-depois.png` / `*-depois-escuro.png` estão na mesma pasta. A rodada de Relatórios é `relatorios.html?v=depois`. `proposta.css` tem as regras de estilo de referência (prefixo `n-`). Quando o plano e o protótipo divergirem, vale o plano (ele já corrige o que não é possível ou foi decidido diferente).

## Global Constraints

- Não alterar cálculo de preço, encaixe, status, numeração de OS nem o conteúdo dos PDFs (só a prévia nova usa o mesmo componente do PDF).
- Cores sempre por token; todo token novo tem valor em `:root` e em `:root[data-tema="escuro"]`.
- Tokens novos (exatos): claro `--c-suave: rgba(5,172,230,.16); --m-suave: rgba(255,10,140,.12); --y-suave: rgba(255,233,0,.35); --lucro-suave: rgba(31,122,61,.14);` escuro `--c-suave: rgba(5,172,230,.22); --m-suave: rgba(255,61,158,.18); --y-suave: rgba(255,233,0,.22); --lucro-suave: rgba(79,209,138,.16);`
- Ícones: só lucide-react (nada de emoji como ícone; o "🎉" do vazio de parados sai).
- Informação nunca só por cor: variação sempre com ▲/▼ + texto; status sempre com o rótulo.
- Atalhos e navegação por teclado atuais continuam: Ctrl+N, Ctrl+S, F2, ↑↓/Enter em Orçamentos, Simulador e Clientes.
- Textos em pt-BR, no tom do app. Nada de "há 1 dias": singular/plural certos.
- Não renomear `data-testid` existentes; nomes acessíveis (aria-label) existentes continuam valendo.
- Classes novas não podem colidir com classes globais já usadas: `.c .m .y .k` (cores CMYK), `.os`, `.desc`, `.tot`, `.status`, `.st`, `.chip`, `.kpi`, `.n` (célula numérica). Prefixos sugeridos por tela: `ini-`, `orcs-`, `orc-`, `sim-`, `cli-`, `cad-`, `conf-`, `rel-`.
- Ao fim: versão 1.0.5 no `package.json` e instalador (`npm run instalador`).

## Review Focus

1. **Período ou cliente sem dados** (faturamento 0, mês anterior 0, cliente sem orçamentos): nada de "NaN%", "Infinity" ou barra vazia quebrada — variação vira "—", barras somem com texto de vazio. → testes em Task 1 (`variacaoPct`) e Task 2.
2. **Nomes longos** (cliente, produto, fornecedor com 40+ caracteres) em cartões, listas e painel lateral: cortam com reticências numa linha, sem empurrar valores/botões. → verificação visual em Task 10 com um cliente de nome longo.
3. **Modo escuro**: todos os blocos novos (bloco do total escuro, balão de WhatsApp, chips, avatares) legíveis no tema escuro. → prints escuros em Task 10.
4. **Janela de 1366 px de largura** (PCs da loja): Simulador em 3 colunas e Orçamentos com painel lateral não podem gerar rolagem horizontal; abaixo de 1280 px o painel/coluna de preço desce para baixo. → verificação em Task 10.
5. **Teclado**: ↑↓/Enter em Orçamentos continua escolhendo/abrindo, e o painel lateral acompanha a seleção sem roubar o foco. → teste em Task 4.

---

## File Structure

- `src/renderer/src/estilo/tokens.css` — + 4 tokens de cor suave (claro/escuro).
- `src/renderer/src/estilo/visual.css` (novo) — peças compartilhadas: cartão de número, variação, progresso, avatar, barra de divisão, busca grande, chave liga/desliga, chip com contagem. Importado em `main.tsx` junto dos outros CSS.
- `src/shared/visual.ts` (novo) — helpers puros de exibição.
- `src/renderer/src/componentes/Visual.tsx` (novo) — componentes de apresentação que usam `visual.css`.
- Uma tela por tarefa: `telas/*.tsx` + o CSS da tela em `estilo/*.css`.
- `src/renderer/src/pdf/PaginaCliente.tsx` (novo) — a página do PDF do cliente sem carregamento de dados, usada pelo PDF e pela prévia.

---

### Task 1: Base visual compartilhada

**Files:**
- Create: `src/shared/visual.ts`, `src/renderer/src/componentes/Visual.tsx`, `src/renderer/src/estilo/visual.css`
- Modify: `src/renderer/src/estilo/tokens.css`, `src/renderer/src/main.tsx` (importar `visual.css` nas duas listas de CSS)
- Test: `tests/visual.test.ts`, `tests/ui/visual.test.tsx`

**Interfaces:**
- Produces (`shared/visual.ts`):
  - `iniciais(nome: string): string` — até 2 letras maiúsculas das palavras com mais de 2 letras; se não houver, primeira letra do nome; `''` para nome vazio.
  - `variacaoPct(atual: number, anterior: number): number | null` — inteiro arredondado; `null` quando `anterior <= 0`.
  - `diasEntre(deDia: string, ateDia: string): number` — dias corridos entre duas datas `AAAA-MM-DD`.
  - `rotuloDia(dia: string, hoje: string): string` — `'hoje'`, `'ontem'`, nome do dia da semana (`'segunda'`…`'domingo'`) até 6 dias atrás, senão `''`.
  - `haQuanto(dias: number): string` — `'hoje'`, `'há 1 dia'`, `'há N dias'`.
- Produces (`componentes/Visual.tsx`):
  - `CartaoNumero(props: { cor: 'c' | 'm' | 'y' | 'lucro'; icone: LucideIcon; rotulo: string; valor: ReactNode; lado?: ReactNode; rodape?: ReactNode; progresso?: number /* 0-100 */; destaque?: 'lucro' | 'alerta' })`
  - `Variacao(props: { pct: number | null; neutro?: boolean })` — `▲ 16%` verde, `▼ 4%` vermelho, `neutro` cinza, `pct === null` → `—`.
  - `Avatar(props: { nome: string; indice: number; tamanho?: number })` — fundo cicla `--c-suave, --m-suave, --y-suave, --lucro-suave, --sup`.
  - `BarraDivisao(props: { partes: { rotulo: string; valor: number; cor: string }[]; legenda?: boolean })` — larguras proporcionais ao total; total 0 → não renderiza nada.
  - `Progresso(props: { pct: number; cor?: string })`
  - `MiniGrafico(props: { valores: number[]; cor: string })` — SVG 84×26 da linha da proposta; menos de 2 valores → nada.

- [ ] **Step 1: Write the failing tests** (`tests/visual.test.ts`)

```ts
expect(iniciais('Mercado Bom Preço')).toBe('MB')
expect(iniciais('Ótica Visão Clara')).toBe('ÓV')
expect(iniciais('Padaria do Zé')).toBe('PD')
expect(iniciais('')).toBe('')
expect(variacaoPct(24860, 21340)).toBe(16)
expect(variacaoPct(900, 1000)).toBe(-10)
expect(variacaoPct(500, 0)).toBeNull()
expect(diasEntre('2026-10-20', '2026-10-30')).toBe(10)
expect(rotuloDia('2026-10-30', '2026-10-30')).toBe('hoje')
expect(rotuloDia('2026-10-29', '2026-10-30')).toBe('ontem')
expect(rotuloDia('2026-10-27', '2026-10-30')).toBe('terça')
expect(rotuloDia('2026-10-01', '2026-10-30')).toBe('')
expect(haQuanto(1)).toBe('há 1 dia')
expect(haQuanto(7)).toBe('há 7 dias')
```

Regra de `iniciais`: primeiras letras das 2 primeiras palavras com mais de 2 letras; se só houver uma, completa com a primeira letra da palavra seguinte, qualquer que seja (`'Padaria do Zé'` → `'PD'`).

- [ ] **Step 2: Run** `npm test -- tests/visual.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3: Implement `shared/visual.ts`.** Datas como string local `AAAA-MM-DD` (mesmo padrão de `hojeLocal`); `diasEntre` via `Date.UTC` para não sofrer com horário de verão.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: UI tests** (`tests/ui/visual.test.tsx`): `Variacao pct={16}` mostra `▲ 16%`; `pct={null}` mostra `—`; `BarraDivisao` com total 0 não renderiza nada; `CartaoNumero` com `progresso={62}` tem um elemento com `style.width === '62%'`.
- [ ] **Step 6: Implement `Visual.tsx`, `visual.css`, tokens.** Estilos copiados de `.superpowers/prototipo/redesign/proposta.css` (`.n-kpi`, `.n-delta`, `.n-prog`, `.n-av`, `.n-fatia`, `.n-busca`) renomeando para `cartao-num`, `variacao`, `progresso`, `avatar`, `divisao`, `busca-grande`; `.chip .q` (contagem) e a chave liga/desliga (`.chave`, de `rodada4.html`).
- [ ] **Step 7: Run** `npm test` e `npm run typecheck` → tudo passa.
- [ ] **Step 8: Commit** `feat: base visual compartilhada (cartão de número, avatar, variação, divisão)`

---

### Task 2: Relatórios

**Files:**
- Modify: `src/renderer/src/telas/Relatorios.tsx`, `src/renderer/src/estilo/relatorios.css`, `src/shared/relatorios.ts`
- Test: `tests/relatorios-regras.test.ts`, `tests/ui/relatorios.test.tsx` (novo; usa `tests/ui/dados-relatorio.ts`)

**Interfaces:**
- Consumes: Task 1 (`CartaoNumero`, `Variacao`, `variacaoPct`, `BarraDivisao`, `Avatar`, `Progresso`, `MiniGrafico`).
- Produces (`shared/relatorios.ts`): `mesesAte(p: Periodo, n: number): Periodo[]` — os `n` meses de calendário terminando no mês de `p.de`, do mais antigo ao mais novo.

- [ ] **Step 1: Failing test:** `mesesAte(periodoDoMes(2026, 10), 6)` devolve 6 períodos de `2026-05-01` a `2026-10-31`, em ordem; `mesesAte(periodoDoMes(2026, 2), 3)` atravessa o ano (`2025-12`, `2026-01`, `2026-02`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** com `periodoDoMes`. **Step 4: Run** → PASS.
- [ ] **Step 5: Tela.** Quando o período é um mês da lista (não "Personalizado"), carregar também os 6 meses de `mesesAte` com `window.api.dadosRelatorio` (um `Promise.all`, mesma proteção de "pedido antigo não sobrescreve" já usada) e montar cada um com `montarRelatorio`. O mês anterior é o penúltimo dessa lista. Em "Personalizado", sem comparação e sem gráfico de 6 meses (os cartões mostram só o número, sem variação, e o cartão do gráfico não aparece).
  - Topo: seletor de mês com setas ‹ › (anterior/próximo dentro da lista `ultimosMeses`; seta do mês atual desabilitada para frente) + a lista suspensa continua acessível ao clicar no rótulo central, incluindo "Personalizado".
  - 4 `CartaoNumero` como no protótipo (Faturamento/c, Lucro/lucro, Pedidos aprovados/m com `progresso = taxaFechamento`, Gasto com material/y com selo "estimado").
  - "Últimos 6 meses": colunas SVG (faturamento total com a parte do lucro em verde, mês atual mais forte, rótulo "24,9 mil" só no último) — portar `colunas()` de `relatorios.html` para um componente local; `role="img"` com aria-label resumindo o melhor mês.
  - "Para onde foi o dinheiro": `BarraDivisao` mão de obra / material / instalação e arte + a frase "De cada R$ 100 que entraram em <mês>, R$ <N> ficaram de mão de obra" (N = `Math.round(lucro / faturamento * 100)`; faturamento 0 → cartão mostra "Sem faturamento neste período.").
  - Serviços com ícone da categoria (o mesmo `Icone` das categorias, pelo nome da categoria; sem ícone → `Tag`), fornecedores com barra empilhada + legenda, clientes em ranking com `Avatar`, atendentes em cartões com `Progresso`, pedidos com chips com contagem (`Todos 38 · Em produção 9 · Entregues 29`).
- [ ] **Step 6: UI test:** com dados de exemplo de 2 meses, o cartão de faturamento mostra `▲` e a % certa; com mês anterior zerado mostra `—`; "Personalizado" não mostra "Últimos 6 meses".
- [ ] **Step 7: Run** `npm test` + `npm run typecheck`. **Step 8: Commit** `feat: novo visual de Relatórios com comparação e 6 meses`

---

### Task 3: Início

**Files:** Modify `telas/Inicio.tsx`, `estilo/inicio.css`; Test `tests/ui/inicio.test.tsx`

**Interfaces:** Consumes Task 1 (`CartaoNumero`, `Avatar`, `Progresso`, `diasEntre`, `haQuanto`).

- [ ] **Step 1: Atualizar teste** em `tests/ui/inicio.test.tsx`: um pedido em produção aprovado há 3 dias mostra "há 3 dias"; a lista de parados mostra o total em reais no cabeçalho ("R$ 6.380,00 parados" com os dados do teste); vazio de parados não tem emoji.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar** como `rodada1.html?tela=inicio`: data em pílula ("Sexta-feira, 30 de outubro"), 4 `CartaoNumero` (Em produção mostra "o mais antigo: N dias" quando houver), "Para chamar hoje" em lista com `Avatar`, nº, resumo, selo de dias (amarelo; rosa quando `dias > cfg.diasParado * 2`, mesma regra do `.dias.forte` atual), valor e botão Chamar verde; "Em produção" com bloco da OS amarelo, `haQuanto(diasEntre(dataLocal(aprovadoEm), hoje))` e botão "✓ Entregue". Comportamentos (WhatsApp, registrar envio, diálogo de entrega) não mudam.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat: novo visual do Início`

---

### Task 4: Lista de Orçamentos com painel lateral

**Files:** Modify `telas/Orcamentos.tsx`, `estilo/orcamento.css` (bloco "lista"); Create `tests/ui/orcamentos.test.tsx`

**Interfaces:** Consumes Task 1 (`Avatar`, `rotuloDia`); `window.api.lerOrcamento(id)` (existente) e `linkWhatsapp`/`window.sistema.abrirWhatsapp` (existentes).

- [ ] **Step 1: Failing tests:** chips mostram contagens por status da lista inteira; ao apertar ↓ a seleção passa para a próxima linha e o painel mostra o cliente dela (com `lerOrcamento` mockado); Enter abre o selecionado; o painel mostra "Total" igual ao `total` da linha.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar** como `rodada1.html?tela=orcamentos`: título com "· N orçamentos", busca grande, chips com bolinha de cor do status + contagem, tabela com nº forte, data `dd/mm` + `rotuloDia`, `Avatar` + nome, linha selecionada com faixa ciano. Painel lateral (320 px, `position: sticky`) carrega `lerOrcamento(atual.id)` quando a seleção muda (descartar resposta de seleção antiga, como em Clientes): nº + status, cliente, data, atendente, WhatsApp, itens (descrição + total de cada item; `ocultarUnitario` não esconde o total), total, botões Abrir orçamento / Duplicar / WhatsApp (mensagem vazia, como em Clientes). Os botões Abrir/Duplicar do topo saem (vão para o painel). Abaixo de 1280 px de largura o painel vai para baixo da tabela.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat: lista de orçamentos com painel do selecionado`

---

### Task 5: Tela do Orçamento

**Files:** Modify `telas/Orcamento.tsx`, `estilo/orcamento.css`; Modify `src/shared/orcamento.ts`; Test `tests/orcamento-regras.test.ts`, `tests/ui/orcamento.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`Avatar`, `BarraDivisao`).
- Produces (`shared/orcamento.ts`): `divisaoValor(o: Orcamento, r: Resumo): { maoDeObra: Centavos; material: Centavos; extras: Centavos }` — `material` = soma de `calculado.material` dos itens com total; `extras` = soma de instalação + arte; `maoDeObra = r.total - material - extras` (inclui ajuste de mínimo, arredondamento e desconto; nunca negativo — se der negativo, 0).

- [ ] **Step 1: Failing test** de `divisaoValor` com 2 itens (valores de `tests/fixtures/cadastro.ts`) e com desconto que zera a mão de obra.
- [ ] **Step 2–4:** Run FAIL → implementar → PASS.
- [ ] **Step 5: Tela**, como `rodada2.html?tela=orcamento`:
  - Topo: título + pílula "Nº 118"; "✓ Tudo salvo" verde / "Alterações não salvas" (texto atual) ; WhatsApp com fundo verde claro. A pílula de status do topo sai (o status aparece na linha do tempo).
  - Barra de status: linha do tempo com 3 bolinhas ligadas por traço (atual amarela com halo, feitas verdes com ✓); cancelado continua com a pílula "Cancelado". Botões de ação iguais aos atuais, na mesma barra.
  - Seções com cabeçalho ícone + título (Cliente, Itens, Condições). `Avatar` dentro do campo Nome. "Mais dados" vira "+ CPF/CNPJ e endereço" / "− CPF/CNPJ e endereço".
  - Itens: grade ícone da categoria do produto | quantidade "1×" | descrição editável + detalhe | "x / un" (ou `•••••` se oculto) | total | ações (opacidade baixa até hover/foco). `data-testid="item-total"` continua no total. "Adicionar produto" vira botão tracejado largo (F2 continua).
  - Formas de pagamento: botões `chip` com `aria-pressed` no lugar dos checkboxes (mesmo estado `o.pagamento`).
  - Anexo: miniatura quando for imagem (usar `window.sistema.lerAnexoImagem`, já usado no PDF) + "vai junto no PDF como Arte / referência".
  - Resumo: desconto com `seg` R$/%; bloco escuro do total (`data-testid="total"` no valor); entrada/retirada lado a lado com o campo de % dentro do bloco da entrada (`data-testid` atuais mantidos); caixa verde "Lucro estimado R$ X · N%" (`data-testid="lucro"` no valor) com `BarraDivisao` de `divisaoValor`.
- [ ] **Step 6: UI test:** marcar "Pix" pelo chip altera `o.pagamento` (salvar e reler mostra Pix); testids continuam achados (rodar `tests/ui/orcamento.test.tsx` existente).
- [ ] **Step 7: Run** `npm test` + typecheck. **Step 8: Commit** `feat: novo visual da tela de orçamento`

---

### Task 6: Simulador de preço

**Files:** Modify `telas/Simulador.tsx`, `componentes/FormularioItem.tsx`, `componentes/DetalheCusto.tsx`, `componentes/EncaixeSvg.tsx`, `estilo/simulador.css`; Modify `src/shared/detalhe.ts`; Test `tests/detalhe.test.ts`, `tests/ui/formulario-item.test.tsx`

**Interfaces:**
- Produces (`shared/detalhe.ts`):
  - `custoAcabamento(item: ItemCalculado, nome: string): number | null` — soma de `linhas` com `materialId === null && rotulo === nome`; `null` se não houver.
  - `aproveitamentoPct(e: ItemEntrada, enc: NonNullable<ItemCalculado['encaixe']>): number | null` — área das peças (`larguraCm × alturaCm × quantidade`) ÷ área de material usada (bobina: `larguraCm do material × comprimentoCm`; chapa: `chapasFracao × largura × altura`; folha: `folhas × largura × altura`), inteiro 0–100; `null` sem medida.

- [ ] **Step 1: Failing tests:** 4 peças 70×50 em bobina de 152 cm com `comprimentoCm = 100` → `92`; acabamento escolhido aparece em `custoAcabamento`; acabamento não escolhido → `null`.
- [ ] **Step 2–4:** FAIL → implementar → PASS.
- [ ] **Step 5: Tela**, como `rodada2.html?tela=simulador`: 3 colunas (lista 330 px | formulário | preço 330 px, `position: sticky`); abaixo de 1280 px a coluna de preço desce para baixo do formulário.
  - Lista agrupada por categoria (cabeçalho por grupo, na ordem das categorias), ícone, ★; filtros `Todos`, `★ Favoritos` e as categorias. ↑↓/Enter continuam (o `useBuscaProdutos` segue dono da navegação; o filtro só reduz `visiveis`).
  - Formulário em 3 passos numerados (Medidas, Acabamentos, Extras e preço). Unidades dentro dos campos. Acabamentos como cartões clicáveis (checkbox real escondido, `label` clicável; cartão mostra "custo R$ x" de `custoAcabamento` quando escolhido; quantidade sugerida continua aparecendo como hoje).
  - Coluna de preço: bloco escuro com preço (`data-testid="preco-total"`), "por unidade" (`data-testid="preco-unitario"`) e "por m²" (`data-testid="preco-m2"`, movido do formulário), caixa de mão de obra com `BarraDivisao` (mão de obra = total − material − arte − instalação), encaixe com selo "N% usado", detalhe do custo em `<details open>` com "calculado → arredondado".
  - `FormularioItem` também é usado na janela de adicionar produto do orçamento: as mudanças nele (passos numerados, cartões de acabamento, unidades) valem nas duas telas — conferir a janela no fim.
- [ ] **Step 6: Run** `tests/ui/formulario-item.test.tsx` e `tests/ui/adicionar-produto.test.tsx` (ajustar seletores só onde o checkbox virou cartão; o nome acessível do checkbox continua o nome do acabamento).
- [ ] **Step 7: Commit** `feat: simulador em três colunas com preço sempre visível`

---

### Task 7: Clientes

**Files:** Modify `telas/Clientes.tsx`, `estilo/clientes.css`; Test `tests/ui/clientes.test.tsx`

**Interfaces:** Consumes Task 1 (`Avatar`, `Progresso`, `haQuanto`, `diasEntre`); `numerosCliente` (existente).

- [ ] **Step 1: Failing test:** ficha mostra "cliente desde <mês> de <ano>" a partir do orçamento mais antigo do histórico; orçamento cancelado aparece com classe de riscado no valor; "Aprovado" mostra "N% do valor orçado" (orçado 0 → sem a frase).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar** como `rodada3.html`: lista com cabeçalho por letra (primeira letra sem acento), `Avatar`, telefone e contagem; ficha em perfil (avatar grande, nome, "cliente desde…", contatos em etiquetas com ícone, botões no topo); 4 cartões pequenos (Orçado, Aprovado verde, Fechamento com `Progresso`, Último pedido `haQuanto`); histórico em linha do tempo (bolinha na cor do status, data, cartão clicável com nº e itens, valor, status, Duplicar). Mês por extenso em minúsculas ("março de 2026").
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat: novo visual de Clientes`

---

### Task 8: Cadastros — Produtos e Materiais (com fornecedor do material)

**Files:** Modify `src/main/db/repositorio.ts` (`listarMateriais`, `materialDe`), `src/shared/motor/tipos.ts` (`Material`), `telas/Produtos.tsx`, `telas/Materiais.tsx`; Create `estilo/cadastros.css` (importar em `main.tsx`); Test `tests/banco.test.ts`, `tests/ui/materiais.test.tsx`

**Interfaces:**
- Produces: `Material.fornecedorId?: number | null` — fornecedor do preço padrão (`material_preco.padrao = 1`); `listarMateriais` passa a selecionar `p.fornecedor_id`.

- [ ] **Step 1: Failing test** (`tests/banco.test.ts`): material com preço padrão de um fornecedor lista com `fornecedorId` desse fornecedor; material sem fornecedor → `null`.
- [ ] **Step 2–4:** FAIL → implementar (só a query e o mapeamento) → PASS.
- [ ] **Step 5: Telas** como `rodada4.html?tela=produtos` e `?tela=materiais`: busca grande, filtros de categoria em chips (substituem o `select`; "Todos" + categorias), chip amarelo "N estimados"/"N para conferir" que filtra só os estimados, chave "Mostrar inativos". Produtos: ícone da categoria, origem em etiqueta, mão de obra com barra (largura = `min(pct, 150) / 150`), Duplicar/Editar como ícones (`aria-label` atuais mantidos). Materiais: tipo em etiqueta colorida (bobina c, chapa m, area y, unidade texto2, barra lucro, lote apagado, folha peca-borda), coluna Fornecedor (nome pelo `fornecedorId` na lista de fornecedores já carregada; sem fornecedor → "—"), custo com unidade em cinza (`descreverCusto` separando valor e sufixo).
- [ ] **Step 6: Run** `tests/ui/materiais.test.tsx` (ajustar o filtro de categoria do `select` para o chip). **Step 7: Commit** `feat: novo visual de Produtos e Materiais`

---

### Task 9: Cadastros — Acabamentos, Fornecedores e Categorias

**Files:** Modify `telas/Acabamentos.tsx`, `telas/Fornecedores.tsx`, `telas/Categorias.tsx`, `estilo/cadastros.css`; Test `tests/ui/cadastros.test.tsx` (novo)

**Interfaces:** Consumes Task 1 (`Avatar`), Task 8 (`Material.fornecedorId`).

- [ ] **Step 1: Failing tests:** cartão de fornecedor mostra "1 material" / "3 materiais" (contagem de materiais ativos com `fornecedorId` igual); cartão de categoria mostra "2 produtos" / "nenhum produto ainda" (produtos ativos com `categoria` igual ao nome); clicar no cartão abre o mesmo diálogo de edição de hoje.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implementar** como `rodada4.html` (acabamentos, fornecedores, categorias): grade de cartões (`repeat(auto-fill, minmax(250px, 1fr))`) + cartão tracejado "Novo …" (mesma ação do botão do topo); cartões são `button` (teclado). Acabamentos: ícone por cobrança (unidade `CircleDot`, metro_largura `Ruler`, metro_contorno `Scan`, fixo `CircleDollarSign`, folha `File`), selo "estimado" embaixo do nome, custo grande com sufixo (`/un`, `/m`, `/folha`, fixo sem sufixo); filtros por cobrança. Fornecedores: `Avatar`, "N materiais" (**sem** "preço atualizado há…": o banco não guarda data do preço por fornecedor). Categorias: ícone colorido, contagem de produtos, ordem "1º", frase explicando a ordem.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat: cadastros em cartões (acabamentos, fornecedores, categorias)`

---

### Task 10: Configurações com prévia real do PDF

**Files:** Create `src/renderer/src/pdf/PaginaCliente.tsx`; Modify `pdf/PdfCliente.tsx`, `telas/Configuracoes.tsx`, `estilo/config.css`; Test `tests/ui/configuracoes.test.tsx`, `tests/componentes.test.ts` (se cobrir o PDF)

**Interfaces:**
- Produces: `PaginaCliente(props: { o: Orcamento; empresa: SeedEmpresa; condicoes: string[]; resumo: Resumo; logoSrc: string; anexo?: ReactNode; onLogo?: () => void; onLogoErro?: () => void }): ReactElement` — exatamente o JSX de `<div className="pdf-pagina">…</div>` que hoje está em `PdfCliente`; `PdfCliente` passa a só carregar dados e renderizar `PaginaCliente`.

- [ ] **Step 1: Refatoração segura:** extrair `PaginaCliente` sem mudar uma classe ou texto. Rodar `npm test` → tudo passa (os testes do PDF provam que nada mudou).
- [ ] **Step 2: Failing UI test:** na aba Empresa, digitar no campo Nome atualiza o texto dentro da prévia (`.pdf-emp b`); a prévia tem proporção A4 (o contêiner tem `aspect-ratio: 210 / 297`).
- [ ] **Step 3: Implementar a prévia:** contêiner `width: 100%; aspect-ratio: 210 / 297; overflow: hidden; position: relative`, `PaginaCliente` dentro com `position: absolute; left: 0; top: 0; height: 297mm; transform-origin: 0 0; transform: scale(k)`, `k = larguraDoContêiner / larguraDaPágina` medido com `ResizeObserver` (escala igual nos dois eixos: nunca esticar). `pdf.css` importado na tela. Orçamento de exemplo fixo (constante no arquivo: 3 itens, total R$ 5.840,00, como no protótipo) com os dados da empresa e as condições **do formulário** (não do banco) e o logo atual (ou o padrão).
- [ ] **Step 4: Resto das abas**, como `rodada5.html?aba=…`:
  - Menu com ícone + descrição.
  - Empresa: condições como lista numerada (✕ remove, "Adicionar condição" acrescenta linha vazia focada); por baixo continua o mesmo texto com uma condição por linha (`form.condicoes`). Aviso "Alterações não salvas" ao lado do Salvar quando `abaSujo`.
  - Orçamento: "R$" e "dias" dentro dos campos; texto de ajuda por campo (textos exatos do protótipo); formas de pagamento como chips com ✕ e "+ Adicionar" (continua salvando uma por linha em `form.formas`).
  - Mensagens: botões que inserem `{cliente}`, `{os}`, `{total}` na posição do cursor; prévia em balão de WhatsApp usando `mensagemWhatsapp`/`mensagemRetorno` com um cliente de exemplo "Mariana", OS 118, total R$ 5.840,00, marcando as partes trocadas.
  - Aparência: 3 cartões com miniatura (Claro, Escuro, Igual ao Windows) no lugar do `seg`, mesmo `escolherTema`.
  - Banco: status grande "Conectado ao banco da loja", caminho em fonte monoespaçada, 3 blocos (Último backup, "Guarda os últimos 30" fixo, Pasta), chave do backup automático, "Restaurar um backup" numa caixa vermelha separada (mesma confirmação de hoje).
- [ ] **Step 5: Run** `npm test` + typecheck. **Step 6: Commit** `feat: configurações com prévia real do PDF e prévia do WhatsApp`

---

### Task 11: Conferência final, versão e instalador

**Files:** Modify `package.json` (versão `1.0.5`)

- [ ] **Step 1:** `npm run typecheck` e `npm test` → tudo passa (anotar a contagem de testes).
- [ ] **Step 2:** `npm run build`; abrir o app construído com Playwright `_electron` (`--user-data-dir` numa cópia de rascunho do banco; o app instalado segura a trava de instância única; navegador: `playwright-core` com `channel: 'msedge'`) e tirar print de cada tela em claro e escuro, em 1440 e 1366 px de largura.
- [ ] **Step 3:** Comparar com `.superpowers/prototipo/redesign/*-depois*.png` e checar a Review Focus: cliente com nome de 45 caracteres, mês sem faturamento, modo escuro, 1366 px sem rolagem horizontal, ↑↓/Enter em Orçamentos.
- [ ] **Step 4:** Mostrar os prints ao dono antes de gerar o instalador; corrigir o que ele pedir.
- [ ] **Step 5:** versão `1.0.5`, `npm run instalador`, commit `chore: versão 1.0.5`.
