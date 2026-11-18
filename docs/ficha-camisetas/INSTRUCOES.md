# Ficha de camisetas aberta no navegador pelo JR Orçamentos

Pedido do Rafael (18/11/2026):
- No orçamento, um botão abre a ficha de pedido de camisetas **no navegador**.
- A ficha já chega com o número da OS, o cliente e os outros dados do orçamento.
- No navegador ele preenche só os detalhes da camiseta, o layout e a lista de nomes, que vem colada do WhatsApp.
- Tudo fica **salvo** para reabrir e imprimir depois.

## Como rodar
Abra o Claude Code nesta pasta e cole:

> Leia `docs/ficha-camisetas/INSTRUCOES.md` e implemente a ficha de camisetas seguindo o arquivo. Trabalhe num ramo novo, rode os testes no fim e me mostre o resultado antes de gerar o instalador.

## Referência pronta (em `referencia/`)
- `ficha-pedido.html`: a ficha aprovada pelo Rafael, em HTML puro, com o visual A4, os campos, o "Colar do WhatsApp", os totais e a impressão. **É a base da página do navegador**: adaptar este arquivo em vez de redesenhar.
- `ficha-pedido-exemplo.pdf` e `ficha-pedido-em-branco.pdf`: como a folha deve sair impressa (Ctrl+P, A4).
- `ler-whats.js` + `ler-whats.test.js`: o leitor da lista do WhatsApp, já testado (`node ler-whats.test.js`). Usar como está na página e levar os mesmos casos para o vitest.

## Regras do projeto
- Seguir o `CLAUDE.md` daqui (skill `andrej-karpathy-skills:karpathy-guidelines`).
- Trabalhar num ramo novo (ex.: `ficha-camisetas`) e não mexer no `main` sem o ok do Rafael.
- Textos em português, no tom das telas que já existem.

## Como funciona

```
[JR Orçamentos]  botão "Ficha de camisetas"
      │  abre o navegador padrão (shell.openExternal)
      ▼
http://127.0.0.1:<porta>/ficha/<orcamentoId>?t=<token>
      │  a página lê e grava pela API local do próprio programa
      ▼
[processo principal do Electron] ──► banco jr-orcamentos.db (tabela ficha) e pasta anexos/
```

### 1. Banco: tabela própria (migração v6)
A ficha fica numa tabela própria, e não no `dados_json` do orçamento. Assim, salvar a ficha pelo navegador não briga com a `versao` do orçamento aberto na tela do programa, e nenhuma das duas telas apaga o que a outra gravou.

```sql
CREATE TABLE ficha (
  orcamento_id INTEGER PRIMARY KEY REFERENCES orcamento(id) ON DELETE CASCADE,
  dados_json TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
```

- Acrescentar como novo item em `MIGRACOES` (`src/main/db/migracoes.ts`). O `VERSAO_ATUAL` sobe sozinho, e o programa já faz backup "antes-de-atualizar".
- No `repositorio.ts`, criar `lerFicha(orcamentoId)` (devolve `null` se não houver) e `salvarFicha(orcamentoId, ficha)` (upsert). Usar o mesmo `escrever(...)` das outras gravações.
- Forma sugerida do `dados_json`:
  ```ts
  interface LinhaFicha { nome: string; modelo: string; tam: string; manga: 'Curta' | 'Longa' | ''; qtd: number | null; obs: string }
  interface FichaCamisetas {
    entrega: string
    gola: string; acabamento: string; corGola: string; punho: string; bolso: string
    tecido: string; tecidoOutro: string; arte: string; local: string; obs: string
    layout: (string | null)[]   // 4 caminhos anexos/...: MC frente, MC costas, ML frente, ML costas
    linhas: LinhaFicha[]
  }
  ```
- Validar o JSON que chega do navegador antes de gravar: tipos, limite de 500 linhas e textos de até 200 caracteres.

### 2. Servidor local (processo principal)
Criar um `src/main/ficha-servidor.ts` com o `http` do Node, sem dependência nova.
- Sobe na primeira vez que o botão é usado, em `127.0.0.1` e porta livre (`listen(0)`), e fecha junto com o programa.
- Um token aleatório por sessão (`crypto.randomUUID()`) vai na URL. Pedido sem o token certo recebe 403. O servidor nunca escuta fora do `127.0.0.1`.
- Rotas:
  - `GET /ficha/:id`: a página (o HTML de referência adaptado) com `ler-whats.js`, a fonte Rubik e o logo.
  - `GET /api/ficha/:id`: `{ cabecalho: { os, data, cliente, telefone, atendente, prazo }, ficha, anexoOrcamento }`, onde `os` vem com `formatarOs`, `data` com `formatarData` e `anexoOrcamento` é o anexo de imagem do orçamento ou `null`.
  - `PUT /api/ficha/:id`: grava a ficha (corpo JSON, até 1 MB).
  - `POST /api/ficha/:id/imagem`: recebe a imagem (png, jpg ou webp, até 10 MB), grava em `anexos/` com a mesma regra de nome do `sistema:escolherAnexo` e devolve o caminho.
  - `GET /anexo?c=anexos/...`: devolve a imagem. Reaproveitar a checagem de `dentro(join(base,'anexos'), alvo)` do `sistema.ts`, para nunca servir arquivo fora de `anexos/`.
- Testar as rotas no vitest: token errado, id inexistente, corpo inválido e caminho fora de `anexos/`.

### 3. Página da ficha (adaptar `referencia/ficha-pedido.html`)
- Ao abrir, chama `GET /api/ficha/:id`. OS, data, cliente, telefone e vendedor (o atendente) **aparecem fixos, sem edição**, porque vêm do programa. A entrega começa com o prazo do orçamento e pode ser editada.
- Na primeira vez, se o orçamento tiver anexo de imagem, ele entra no primeiro quadro do layout.
- Os quadros do layout enviam a imagem por `POST .../imagem` e guardam o caminho devolvido.
- **Salvamento automático:** `PUT` cerca de 1 s depois da última mudança. No topo, mostrar "Salvo", "Salvando…" ou "Não foi possível salvar: o JR Orçamentos está aberto?". Se a gravação falhar, os dados não podem sumir da tela.
- Manter o "Colar do WhatsApp" (manga padrão **Curta**: pedido sem especificar é manga curta), os totais automáticos e o botão "Imprimir / salvar PDF". O resto continua como está na referência.
- Tirar da página o modo `?exemplo` e o botão "Limpar ficha", porque agora a ficha é salva.

### 4. Tela do orçamento (`telas/Orcamento.tsx`)
- Botão **"Ficha de camisetas"** perto dos botões de PDF. Antes de o orçamento ser salvo, ele fica desabilitado com a dica "Salve o orçamento primeiro".
- Ao clicar, o processo principal sobe o servidor se ainda não estiver no ar e abre a URL no navegador padrão.
- Se o orçamento já tiver ficha, mostrar ao lado algo como "Ficha: 13 peças" (lido do banco), para se ver que existe.
- Canal novo `sistema:abrirFicha` (ou o nome que combinar com os que já existem) no `sistema.ts`, no `preload` e no `shared/api.ts`.

### 5. Testes e entrega
- Vitest:
  - leitor do WhatsApp com os casos de `referencia/ler-whats.test.js`;
  - migração v6 em banco novo e em banco v5;
  - `salvarFicha` e `lerFicha` (ida e volta, upsert, apagar o orçamento apaga a ficha);
  - rotas do servidor;
  - botão desabilitado em orçamento novo.
- `npm test` e `npm run typecheck` passando.
- Versão **1.0.7** no `package.json`.
- Mostrar ao Rafael a página aberta no navegador e uma impressão de exemplo. O `npm run instalador` só roda depois do ok dele.

## Avisos para o Rafael
- Os 3 computadores precisam ser atualizados no mesmo dia, começando pelo do Josevaldo, porque o banco muda de versão. Um computador desatualizado mostra o aviso que o programa já tem ("Este banco foi atualizado por uma versão mais nova") e não perde dados.
- A ficha só salva com o JR Orçamentos aberto, porque é ele quem grava no banco. Para imprimir depois: abrir a OS, clicar em "Ficha de camisetas" e dar Ctrl+P.
