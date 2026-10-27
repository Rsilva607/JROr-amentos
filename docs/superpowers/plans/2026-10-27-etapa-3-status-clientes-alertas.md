# Etapa 3 — Status, clientes e alertas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O orçamento ganha o fluxo Aguardando → Em produção → Entregue (e Cancelar/Reabrir). O Início mostra os orçamentos parados com o botão "Chamar" no WhatsApp e os pedidos em produção. A tela Clientes traz busca, ficha e histórico. Orçamentos vencidos avisam e oferecem recalcular.

**Architecture:** Regras puras em `src/shared/orcamento.ts` (transições, dias parado, vencido, mensagem de retorno, números do Início e do cliente). Migração v4 adiciona datas de envio e de status ao orçamento. `mudarStatus` e `registrarEnvio` são operações próprias do repositório: só `mudarStatus` incrementa `versao`. Telas novas seguem os protótipos aprovados.

**Tech Stack:** a mesma da Etapa 2, sem dependências novas.

**Spec:** `docs/especificacao-sistema-orcamento.md` (seções 7 e 8.2 itens 1 e 4) + `prompt-sistema-orcamento-jr.md` ("Fluxo / status", "Clientes", "Acompanhamento e alertas").
**Referência visual aprovada pelo dono (obrigatória):** `.superpowers/prototipo/e3-inicio.png`, `e3-clientes.png` e `e3-status.png`. Fontes: `inicio.html`, `clientes.html`, `status.html`, `etapa3.css`, `estilo.css` e `comum.js` na mesma pasta.

**Fora desta etapa:** relatórios, PDF interno, backup, tela de Configurações, local do banco e instalador (Etapa 4).

## Global Constraints

- Tudo em pt-BR; `R$ 1.234,56`; `dd/mm/aaaa`; dinheiro em centavos; todo preço passa por `resumir` / motor (nenhuma conta de dinheiro na UI).
- Valores iniciais novos vão no seed (`configOrcamento.diasParado = 3` e `configOrcamento.mensagemRetorno = "Olá, {cliente}! Tudo bem? Passando para saber se ficou alguma dúvida sobre o orçamento nº {os}, no valor de {total}. Posso ajudar a fechar o pedido?"`). Bancos existentes recebem as chaves que faltarem.
- Toda gravação via `escrever` (IMMEDIATE); erros como `Resposta {ok:false}`; renderer usa `chamar`/`tentar`.
- Datas "hoje" são locais, no formato `AAAA-MM-DD`. Datas com hora são ISO.
- Telas novas: prints com Playwright (`playwright-core` em `C:\Users\Admin\AppData\Local\Temp\claude\C--Users-Admin-Documents-Or-amento-JR-Comunica--o\552444ee-d114-459d-a6fd-7faed2c3982b\scratchpad\pw`, `chromium.launch({channel:'msedge'})`, `window.api`/`window.sistema` falsos com dados do seed) em `.superpowers/prototipo/t3-*.png`, comparados com os protótipos.
- **CSS**: regras de componente que estilizam `input` devem usar o mesmo seletor de tipo da regra geral (ex.: `.x input[type=search]`), porque os CSS carregam em ordem variável. Foi a causa do bug da lupa.

## Review Focus

1. **Status mudado em outro computador** com o orçamento aberto → salvar dá o aviso de conflito (não sobrescreve), e o botão de status no editor aberto também respeita a `versao`. *Testes nas Tasks 2 e 4.*
2. **Transição inválida** (ex.: Entregue → Aguardando, Cancelado → Entregue, Aprovar sem itens válidos) → recusada com mensagem clara, na regra e no banco. *Testes nas Tasks 1 e 2.*
3. **Parado/vencido na virada de mês e de ano**, e orçamento nunca enviado → dias contados por data local sem erro de fuso. *Teste na Task 1.*
4. **Salvar um orçamento antigo** de um cliente cujo telefone mudou num orçamento mais novo → o cadastro do cliente **não volta** ao telefone antigo. *Teste na Task 2.*
5. **Nome igual a cliente existente** ("erika vilhalva" × "Érika Vilhalva") → sugestão de usar o cadastro existente, sem criar duplicado automaticamente. *Testes nas Tasks 2 e 4.*

---

## Mapa de arquivos

```
seed/cadastro-inicial.json                     + diasParado, mensagemRetorno
src/shared/orcamento.ts                        + regras de status, parado, vencido, retorno, números
src/main/db/migracoes.ts                       + v4
src/main/db/abrir.ts / repositorio.ts          + mudarStatus, registrarEnvio, clientes, listas ampliadas
src/shared/api.ts                              + métodos novos
src/renderer/src/telas/Orcamento.tsx           + barra de status, faixa de vencido, envio registrado, cliente semelhante
src/renderer/src/telas/Orcamentos.tsx          + filtros por status
src/renderer/src/telas/Inicio.tsx (+ inicio.css)        novo
src/renderer/src/telas/Clientes.tsx (+ clientes.css)    novo
tests/status-regras.test.ts, tests/status-banco.test.ts, tests/ui/status.test.tsx,
tests/ui/inicio.test.tsx, tests/ui/clientes.test.tsx
```

---

### Task 1: Regras de status, parados, vencidos e números

**Files:** Modify `src/shared/orcamento.ts`, `src/shared/seed.ts` (tipo), `seed/cadastro-inicial.json`. Create `tests/status-regras.test.ts`.

**Interfaces — Produces:**

```ts
export interface ConfigOrcamento { …existentes; diasParado: number; mensagemRetorno: string }
export interface ItemListaOrcamento {
  id: number; os: number; data: string; clienteId: number | null; clienteNome: string; telefone: string
  atendente: string; status: StatusOrcamento; total: Centavos; resumoItens: string   // "Banner 1x2m + 2 itens"
  ultimoEnvio: string | null; aprovadoEm: string | null; entregueEm: string | null; validadeDias: number
}
export const ROTULO_STATUS: Record<StatusOrcamento, string>   // Aguardando, Em produção, Entregue, Cancelado
export function podeMudarStatus(de: StatusOrcamento, para: StatusOrcamento): boolean
export function diasEntre(deIso: string, ateIso: string): number            // datas locais AAAA-MM-DD (ou ISO com hora: usa a data local)
export function diasParado(o: ItemListaOrcamento, hoje: string): number | null   // null se status ≠ aguardando
export function estaParado(o: ItemListaOrcamento, hoje: string, cfg: ConfigOrcamento): boolean
export function estaVencido(o: { data: string; validadeDias: number; status: StatusOrcamento }, hoje: string): boolean
export function mensagemRetorno(modelo: string, o: ItemListaOrcamento): string
export interface NumerosInicio { aguardando: number; valorAguardando: Centavos; parados: number; valorParados: Centavos
  producao: number; aprovadosMes: number; taxaFechamentoMes: number /* 0–100, inteiro */ }
export function numerosInicio(lista: ItemListaOrcamento[], hoje: string, cfg: ConfigOrcamento): NumerosInicio
export interface NumerosCliente { orcado: Centavos; aprovado: Centavos; fechados: number; total: number; ultimoPedido: string | null }
export function numerosCliente(lista: ItemListaOrcamento[]): NumerosCliente
```

Regras:
- Transições: `aguardando → producao | cancelado`; `producao → entregue | cancelado | aguardando` ("voltar"); `cancelado → aguardando` (reabrir); `entregue →` nenhuma.
- `diasParado` = dias desde `ultimoEnvio ?? data`. `estaParado`: `status === 'aguardando'` e `diasParado > cfg.diasParado`.
- `estaVencido`: só para `aguardando`, e quando `hoje > data + validadeDias`.
- `mensagemRetorno`: troca `{cliente}` (primeiro nome, ou "tudo bem"), `{os}` e `{total}`, como `mensagemWhatsapp`.
- `numerosInicio`: "aprovados no mês" = `aprovadoEm` no mês de `hoje`; "taxa de fechamento do mês" = aprovados no mês ÷ orçamentos criados no mês (exceto cancelados) × 100, arredondado; sem orçamentos → 0.
- `numerosCliente`: `orcado` = soma dos não cancelados; `aprovado` = soma de produção + entregue; `fechados` = produção + entregue; `total` = não cancelados; `ultimoPedido` = maior `aprovadoEm`.

- [ ] **Step 1: testes**

```ts
expect(podeMudarStatus('aguardando', 'producao')).toBe(true)
expect(podeMudarStatus('entregue', 'aguardando')).toBe(false)
expect(podeMudarStatus('cancelado', 'entregue')).toBe(false)
expect(podeMudarStatus('cancelado', 'aguardando')).toBe(true)
expect(diasEntre('2026-12-30', '2027-01-02')).toBe(3)
expect(diasEntre('2026-10-31T23:30:00-04:00', '2026-11-01')).toBe(1)
expect(diasParado({ ...l, status: 'aguardando', data: '2026-10-14', ultimoEnvio: null }, '2026-10-27')).toBe(13)
expect(diasParado({ ...l, status: 'aguardando', data: '2026-10-01', ultimoEnvio: '2026-10-24T10:00:00' }, '2026-10-27')).toBe(3)
expect(estaParado({ ...l, ultimoEnvio: '2026-10-24T10:00:00' }, '2026-10-27', { ...cfg, diasParado: 3 })).toBe(false)   // 3 não é > 3
expect(estaParado({ ...l, ultimoEnvio: '2026-10-23T10:00:00' }, '2026-10-27', { ...cfg, diasParado: 3 })).toBe(true)
expect(estaParado({ ...l, status: 'producao', data: '2026-01-01' }, '2026-10-27', cfg)).toBe(false)
expect(estaVencido({ data: '2026-09-20', validadeDias: 30, status: 'aguardando' }, '2026-10-21')).toBe(true)
expect(estaVencido({ data: '2026-09-20', validadeDias: 30, status: 'aguardando' }, '2026-10-20')).toBe(false)
expect(estaVencido({ data: '2026-09-20', validadeDias: 30, status: 'entregue' }, '2026-12-01')).toBe(false)
expect(mensagemRetorno(cfgSeed.mensagemRetorno, { ...l, os: 971, clienteNome: 'Erika Vilhalva', total: 13000 }))
  .toBe('Olá, Erika! Tudo bem? Passando para saber se ficou alguma dúvida sobre o orçamento nº 971, no valor de R$ 130,00. Posso ajudar a fechar o pedido?')
expect(numerosInicio(listaExemplo, '2026-10-27', cfg)).toMatchObject({ aguardando: …, parados: …, producao: …, aprovadosMes: …, taxaFechamentoMes: … })
expect(numerosCliente(listaErika)).toEqual({ orcado: 129000, aprovado: 90000, fechados: 3, total: 4, ultimoPedido: '2026-10-19' })   // monte a lista para dar esses números
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar e adicionar `diasParado`/`mensagemRetorno` ao seed e ao tipo. **Step 4:** `npm test` → PASS. **Step 5:** commit `feat: regras de status, parados e vencidos`.

---

### Task 2: Banco — status, envios e clientes

**Files:** Modify `src/main/db/migracoes.ts` (v4), `src/main/db/abrir.ts`, `src/main/db/repositorio.ts`, `src/shared/api.ts`. Create `tests/status-banco.test.ts`.

**Interfaces — Produces** (todos em `METODOS_REPO`; leituras em `METODOS_LEITURA`):

```ts
salvarOrcamento(o): { id: number; os: number; versao: number; clienteId: number | null }      // passa a devolver clienteId
mudarStatus(id: number, para: StatusOrcamento, versao: number): { versao: number }
registrarEnvio(id: number): void                     // grava ultimo_envio_em = agora; NÃO muda versao
listarOrcamentos(): ItemListaOrcamento[]             // agora com os campos novos da Task 1
listarClientes(texto: string): (Cliente & { orcamentos: number })[]   // todos se '' (ordem alfabética, sem acento)
lerCliente(id: number): Cliente
orcamentosDoCliente(clienteId: number): ItemListaOrcamento[]          // mais recente primeiro
clienteSemelhante(nome: string, ignorarId: number | null): Cliente | null   // mesmo nome por normalizarBusca
```

- v4: `ALTER TABLE orcamento ADD COLUMN ultimo_envio_em TEXT; … aprovado_em TEXT; … entregue_em TEXT; … cancelado_em TEXT; CREATE INDEX ix_orcamento_status ON orcamento(status);`
- `abrirBanco`: além de criar `configOrcamento` quando falta, **completa as chaves que faltarem** com os valores do seed (`diasParado`, `mensagemRetorno`), sem mexer nas existentes.
- `mudarStatus`: em `escrever`; lê o status atual; `podeMudarStatus` falso → `Error('Não é possível passar de <rótulo> para <rótulo>.')`; `UPDATE … SET status=?, versao=versao+1, <data do status>=agora WHERE id=? AND versao=?`; 0 linhas → o mesmo erro de conflito da Etapa 2. Ao ir para `producao`, exige pelo menos 1 item com total válido (senão `Error('Adicione pelo menos um item com preço antes de aprovar.')`). `aguardando` (reabrir ou voltar) limpa `aprovado_em` e `cancelado_em`.
- `resumoItens`: descrição do 1º item, mais " + N itens" quando houver mais.
- **Cadastro do cliente ao salvar** (corrige o risco 4): o cadastro só é atualizado com os dados do orçamento quando eles **mudaram em relação ao snapshot já salvo naquele mesmo orçamento** (ou quando o orçamento é novo). Assim, salvar de novo um orçamento antigo sem mexer no cliente não sobrescreve um telefone mais novo.

- [ ] **Step 1: testes**

```ts
test('aprovar → producao com aprovado_em; entregue com entregue_em; versao sobe', …)
test('transição inválida é recusada com mensagem', () => expect(() => repo.mudarStatus(id, 'aguardando', v /* de entregue */)).toThrow(/Não é possível passar de Entregue para Aguardando/))
test('aprovar sem itens válidos é recusado', …)
test('status mudado em outra conexão → mudarStatus e salvarOrcamento com versao velha dão conflito', …)
test('registrarEnvio grava a data e não muda a versao (o editor aberto continua salvando)', …)
test('salvar orçamento antigo não volta o telefone do cliente atualizado num orçamento mais novo', …)
test('salvarOrcamento devolve clienteId', …)
test('clienteSemelhante acha "Érika Vilhalva" por "erika  vilhalva" e ignora o próprio id', …)
test('listarClientes com contagem e orcamentosDoCliente em ordem', …)
test('banco com configOrcamento antigo ganha diasParado e mensagemRetorno sem perder proximaOs', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS. **Step 5:** commit `feat: status, envios e clientes no banco`.

---

### Task 3: Status e vencido na tela de orçamento

**Files:** Modify `src/renderer/src/telas/Orcamento.tsx`, `src/renderer/src/telas/Orcamentos.tsx`, `src/renderer/src/estilo/orcamento.css`. Create `tests/ui/status.test.tsx`.

**Interfaces — Consumes:** Tasks 1–2.

Igual a `e3-status.png`:
- Abaixo do topo, um cartão com as etapas **1 · Aguardando › 2 · Em produção › 3 · Entregue** (feita = preta, atual = contorno preto; Cancelado aparece como pílula cinza no lugar das etapas) e os botões conforme o status:
  - aguardando: **Cancelar pedido** e **Aprovado — iniciar produção**;
  - produção: **Voltar para aguardando**, **Cancelar pedido** e **Entregue**;
  - cancelado: **Reabrir**;
  - entregue: só o texto "Entregue em dd/mm/aaaa".
- Botão de status: se houver alterações, salva antes; depois chama `mudarStatus(id, para, versao)` e atualiza `status`/`versao`; erro → banner. Cancelar pede confirmação.
- **Aprovar orçamento vencido**: pergunta antes, com "Recalcular e aprovar", "Aprovar como está" e "Voltar".
- **Faixa de vencido** (`estaVencido`) ao abrir, com "Recalcular com custos atuais" (o recálculo da Etapa 2).
- **Duplicar** um orçamento vencido: o editor abre a cópia e mostra "Cópia de um orçamento vencido — confira os preços" com o botão Recalcular.
- Depois de salvar o PDF ou abrir o WhatsApp com sucesso, chamar `registrarEnvio(id)`.
- Usar `clienteId` devolvido por `salvarOrcamento` e remover o `lerOrcamento` extra.
- **Cliente semelhante**: ao sair do campo Nome sem ter escolhido da lista, se `clienteSemelhante` achar alguém, aparece embaixo "Já existe **Érika Vilhalva** — (67) 99812-4410. **Usar este cadastro**". Ignorar mantém como cliente novo.
- Lista de orçamentos: filtros por status (chips: Todos, Aguardando, Em produção, Entregues, Cancelados) e coluna de status colorida (`.st` / `.st.prod` / `.st.ent` / `.st.canc` do protótipo).

- [ ] **Step 1: testes** (jsdom, APIs falsas):

```ts
test('aguardando mostra Cancelar e Aprovado; aprovar chama mudarStatus e mostra Em produção', …)
test('aprovar com alterações salva antes', …)
test('aprovar vencido pergunta; "Recalcular e aprovar" recalcula e depois aprova', …)
test('conflito ao mudar status mostra a mensagem e mantém a tela', …)
test('faixa de vencido aparece só quando vencido', …)
test('PDF salvo chama registrarEnvio', …)
test('cliente semelhante: aparece a sugestão e "Usar este cadastro" preenche id e dados', …)
test('filtro Em produção na lista mostra só os de produção', …)
```

- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; print `t3-status.png` comparado com `e3-status.png`. **Step 5:** commit `feat: status e vencido no orçamento`.

---

### Task 4: Início

**Files:** Create `src/renderer/src/telas/Inicio.tsx`, `src/renderer/src/estilo/inicio.css`, `tests/ui/inicio.test.tsx`. Modify `src/renderer/src/App.tsx` (Início real, que passa a ser a tela inicial; Ctrl+N abre Novo orçamento de qualquer tela, respeitando o aviso de alterações).

Igual a `e3-inicio.png`:
- Saudação com o atendente lembrado neste computador e a data.
- Os 4 números de `numerosInicio`.
- **Orçamentos parados** (`estaParado`, mais parados primeiro): OS, cliente + `resumoItens` + "enviado dd/mm" (ou "criado dd/mm"), total, pílula "N dias" (rosa quando passar do dobro de `diasParado`, amarela antes disso), botão **Chamar**. Chamar abre o WhatsApp com `mensagemRetorno` (`linkWhatsapp`; sem telefone → aviso) e chama `registrarEnvio`.
- **Em produção** (mais antigos primeiro): OS, cliente + resumo, aprovado em dd/mm, botão **Entregue** (`mudarStatus` com a `versao`). A linha sai da lista depois.
- Clicar numa linha abre o orçamento. Listas vazias mostram "Nenhum orçamento parado 🎉" e "Nada em produção".
- Os dados recarregam ao entrar na tela.

- [ ] **Step 1: testes:** números com uma lista conhecida; parados ordenados e pílula rosa/amarela; Chamar monta o link certo e registra o envio; Entregue chama `mudarStatus` e tira a linha; listas vazias.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; print `t3-inicio.png` comparado com `e3-inicio.png`. **Step 5:** commit `feat: início com parados e produção`.

---

### Task 5: Clientes

**Files:** Create `src/renderer/src/telas/Clientes.tsx`, `src/renderer/src/estilo/clientes.css`, `tests/ui/clientes.test.tsx`. Modify `App.tsx` (tela Clientes; "Novo orçamento" do cliente abre o editor já com esse cliente).

Igual a `e3-clientes.png`:
- **Esquerda**: busca (nome, telefone ou CPF/CNPJ, sem acento) e lista com nome, telefone e nº de orçamentos.
- **Direita**: ficha com nome, botões **WhatsApp** (abre a conversa sem texto: `linkWhatsapp(tel, '')`), **Editar** e **Novo orçamento**; campos WhatsApp, CPF/CNPJ e endereço; linha de números (`numerosCliente`: Orçado, Aprovado, Fechamento "3 de 4", Último pedido).
- **Histórico de orçamentos**: OS, data, `resumoItens`, total, status e **Duplicar**. Clicar abre o orçamento; Duplicar abre a cópia (com o aviso de vencido da Task 3, se for o caso).
- **Novo cliente / Editar**: diálogo com os campos do cliente → `salvarCliente`. Ao criar, se `clienteSemelhante` achar alguém, avisa "Já existe… Abrir cadastro existente?".

- [ ] **Step 1: testes:** busca sem acento por nome e por dígitos do telefone; ficha e números; histórico abre/duplica; editar salva; novo cliente com nome repetido mostra o aviso; "Novo orçamento" abre o editor com o cliente.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `npm test` → PASS; print `t3-clientes.png` comparado com `e3-clientes.png`. **Step 5:** commit `feat: tela de clientes`.

---

## Ao terminar a Etapa 3

Mostrar os prints `t3-*.png` e como testar no app real: aprovar e entregar um pedido; cancelar e reabrir; deixar um orçamento parado (mudar a data no banco de teste ou usar `diasParado`) e "Chamar"; abrir um vencido; ficha e histórico do cliente. Próxima etapa: Etapa 4 (PDF interno, relatórios, backup, Configurações, local do banco, instalador).
