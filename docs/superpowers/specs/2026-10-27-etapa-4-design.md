# Etapa 4 — PDF interno, relatórios, Configurações, banco em rede, backup e instalador

Data: 27/10/2026. Autoridade acima deste documento: `prompt-sistema-orcamento-jr.md` (o pedido do dono) e `docs/especificacao-sistema-orcamento.md`. As marcas **[dono]** indicam o que o dono disse nesta conversa. **[minha decisão]** indica uma escolha feita por quem desenhou, que o dono pode revisar.

Protótipos aprovados pelo dono em 27/10/2026, que são a referência visual obrigatória: `.superpowers/prototipo/e4-relatorios.png`, `e4-pdf-mes.png`, `e4-pdf-interno.png`, `e4-config-empresa.png` e `e4-config-banco.png`. Os HTMLs ficam ao lado: `relatorios.html`, `pdf-mes.html`, `pdf-interno.html`, `configuracoes.html`, `etapa4.css`, `pdf-e4.css` e `e4-dados.js`.

## 1. Por que e para quem

A JR é uma empresa familiar com 3 computadores na mesma rede da loja **[dono]**. As Etapas 1 a 3 entregaram o motor de preço, o orçamento, o PDF do cliente, os status, o Início e os Clientes. Hoje o programa roda só com `npm`: grava o banco em `userData` de cada computador, não tem backup e não tem tela de configurações.

A Etapa 4 transforma isso num programa de verdade para a loja:
- os 3 computadores usam **um único banco**, numa pasta compartilhada do computador do dono **[dono]**;
- os dados ficam protegidos por backup;
- o dono fecha o mês com números e um PDF para o **controle fiscal** **[dono]**;
- o programa é instalado por um `.exe`, como qualquer software.

Sucesso, na visão do dono:
- No fim do mês, ele abre Relatórios, vê quantos pedidos foram aprovados, quanto deu de lucro e quanto foi gasto em material, também por fornecedor, e imprime o PDF do mês **[dono]**.
- Os 3 computadores enxergam os mesmos orçamentos.
- Se o computador dele quebrar, existe backup.

## 2. Objetivos

1. **PDF interno de um orçamento**: botão "PDF interno" no editor (o mesmo lugar do "PDF do cliente").
2. **Relatórios** com período, números, quadros, lista de pedidos, **PDF do mês (controle)**, **Imprimir relatório** e **Exportar Excel**.
3. **Configurações** com as abas Empresa e PDF, Orçamento, Mensagens e Banco de dados e backup.
4. **Local do banco escolhido em cada computador**, com tratamento claro quando a pasta não está acessível.
5. **Backup**: "Fazer backup agora", "Restaurar", backup automático diário e backups antes de restaurar e antes de migrar o esquema.
6. **Instalador** `.exe` (electron-builder, NSIS) com atalhos, e **README** em português.

## 3. Fora do escopo (não fazer)

- Registrar compras reais e notas fiscais. O gasto com material é **estimado** a partir dos orçamentos aprovados **[dono]**.
- Senha ou perfis. **Todos podem abrir os relatórios** **[dono]**.
- CPF/CNPJ do cliente e forma de pagamento no PDF do mês **[dono]**.
- Atualização automática pela internet. Atualizar é instalar o `.exe` novo por cima.
- Servidor, nuvem ou sincronização. O banco é um arquivo numa pasta compartilhada.
- Cadastros de Equipe e Máquinas, e reajuste em massa. Ficam para depois, se o dono pedir.

Seria um fracasso, mesmo funcionando:
- os números do Relatório, do PDF do mês e do PDF interno não baterem entre si;
- o programa criar um banco vazio em silêncio quando a pasta da rede estiver fora do ar;
- uma restauração apagar dados sem que haja um backup de antes.

## 4. Regras dos números (valem para tela, PDF do mês e PDF interno)

- **Pedido aprovado no período**: tem `aprovado_em` dentro do período, pela data local, e status `producao` ou `entregue`. Os cancelados ficam fora, como no Início. **[dono]** O pedido conta no mês da **aprovação**.
- **Valores de cada pedido**: vêm do orçamento salvo, com os custos congelados quando ele foi salvo, nunca do custo de hoje. Usar `resumir` e o motor; nenhuma conta de dinheiro na interface.
  - **Faturamento** = total do pedido (depois de desconto e mínimo).
  - **Material** = soma de `calculado.material` dos itens.
  - **Instalação e arte** = soma de `instalacao + arte` dos itens.
  - **Lucro** = `resumir(...).lucro` (mão de obra − desconto + ajuste do mínimo). Vale a regra da especificação: "lucro = mão de obra".
  - Deve valer, centavo por centavo, **faturamento = material + instalação e arte + lucro**. Os testes verificam isso.
- **Taxa de fechamento** = aprovados no período ÷ orçamentos criados no período (a mesma fórmula do Início). Pode passar de 100%; nesse caso mostrar o número como está.
- **Orçado no período** = soma dos totais dos orçamentos criados no período, exceto os cancelados.
- **Gasto por fornecedor** **[dono]**, estimado:
  - Cada linha de custo dos itens aprovados (`calculado.linhas`, com `materialId`) é atribuída ao fornecedor do **preço padrão atual** daquele material (`material_preco.padrao = 1`).
  - Material sem fornecedor vai para "Sem fornecedor".
  - Itens de preço livre não têm linhas de material e não aparecem.
  - Itens terceirizados: o custo do fornecedor da gráfica entra no fornecedor do produto/material.
  - A soma por fornecedor precisa bater com o total de Material. Se as linhas não somarem exatamente o `material` do item, a diferença vai para o fornecedor da maior linha. **[minha decisão]**
  - **[minha decisão]** Usar o fornecedor atual, e não um congelado no pedido, porque o snapshot não guarda o fornecedor. Para uma estimativa, o dono aceitou.
- **Serviços mais vendidos**: por categoria do produto; faturamento = soma do total dos itens; "pedidos" = em quantos pedidos a categoria aparece.
- **Clientes que mais compram**: top 5 por faturamento no período.
- **Por atendente**: orçados (criados no período), aprovados (no período), fechamento e faturamento.

## 5. Telas e saídas (seguir os protótipos)

### 5.1 Relatórios (`e4-relatorios.png`)
- **Período**: abre no **mês atual** **[minha decisão]**. O seletor oferece mês (atual, anterior e outros meses) e "Personalizado" (de/até).
- **Topo**: Exportar Excel · Imprimir relatório · **PDF do mês (controle)** (em destaque).
- **4 números**:
  - Pedidos aprovados, com "de N orçados · fechamento X%";
  - Faturamento, com "orçado no período";
  - Lucro, em verde, com "% do faturamento";
  - Gasto com material, com "estimado · + R$ instalação e arte".
- **Quadros**: gasto por fornecedor (barras, total e %), serviços mais vendidos, clientes que mais compram e por atendente.
- **Pedidos aprovados no período**: filtros Todos / Em produção / Entregues. Colunas: OS, aprovado, cliente + resumo dos itens, atendente, total, material, lucro e status. Clicar abre o orçamento.
- **Recarrega** ao entrar na tela e ao trocar o período. Se a carga falhar, mostra o erro e não mostra quadros vazios.

### 5.2 PDF do mês, para controle (`e4-pdf-mes.png`)
- A4, no estilo dos PDFs existentes, marcado como **USO INTERNO**.
- Página 1: os 4 totais; a tabela de pedidos (OS, aprovado, cliente · itens, total, material, inst./arte, lucro) com linha de total; e a tabela de material por fornecedor.
- **Páginas seguintes**: o detalhamento de cada pedido, igual ao PDF interno (5.3), em ordem de aprovação.
- Sem CPF/CNPJ e sem forma de pagamento **[dono]**. O rodapé mostra quando e por quem foi gerado (o atendente lembrado neste computador).
- Ação: escolher onde salvar, com o nome sugerido `Controle JR AAAA-MM.pdf`, salvar e abrir o arquivo. **[minha decisão]** O mesmo vale para o "Imprimir relatório".

### 5.3 PDF interno de um orçamento (`e4-pdf-interno.png`)
- Selo "USO INTERNO — não enviar ao cliente".
- Título "Orçamento nº N · detalhamento", com data, aprovação (se houver) e atendente; cliente com nome e telefone.
- Um quadro por item com:
  - as linhas de custo (rótulo, cálculo legível com quantidade × custo unitário e, quando houver encaixe, "X de Y peças na chapa · aproveitamento Z%");
  - o subtotal de material;
  - instalação e arte separadas (no PDF do cliente elas ficam embutidas);
  - a **mão de obra (lucro)** com o % aplicado.
  - A especificação pede mostrar "os dois sentidos": quando o preço foi digitado à mão (`ajustadoManualmente`), mostrar o % resultante e o preço.
- **Resumo**: total do pedido, material, instalação e arte, e lucro com o % da venda. Desconto e ajuste do mínimo aparecem como linhas quando existirem.
- Botão "PDF interno" no editor; o arquivo sugerido é `OS N - interno.pdf`. Só aparece para orçamentos salvos.

### 5.4 Configurações (`e4-config-empresa.png`, `e4-config-banco.png`)
Abas à esquerda. Cada aba salva com "Salvar configurações" e tem "Descartar". Ao sair com alterações, avisa como o editor de orçamento já faz.

- **Empresa e PDF**:
  - **Logo**: upload de PNG/JPG guardado **no banco**, para os 3 computadores verem o mesmo. Na falta dele, usar o logo embutido atual.
  - **Dados da empresa**: nome, CNPJ, WhatsApp, e-mail, endereço, chave PIX e titular.
  - **Condições**: uma por linha.
  - Os PDFs do cliente e o interno passam a ler a logo e os dados daqui.
- **Orçamento**:
  - valor mínimo do pedido e passo de arredondamento (`Config` do motor);
  - validade padrão, formas de pagamento, modelo de prazo e dias para "parado";
  - **número da próxima OS**: só pode **aumentar**, e o valor é validado na gravação, dentro da transação, para nunca repetir.
- **Mensagens**: mensagem do WhatsApp do orçamento e mensagem de retorno dos parados, com a lista dos marcadores aceitos (`{cliente}`, `{os}`, `{total}` etc., os que já existem).
- **Banco de dados e backup**: ver 6 e 7.

## 5.5 Número da OS com três dígitos [dono]

A OS aparece sempre com no mínimo 3 dígitos: 001, 002, …, 999, 1000. Isso vale na tela, nas listas, nos PDFs, nos nomes de arquivo (`OS 001 …`) e no marcador `{os}` das mensagens. No banco, a OS continua sendo um número inteiro. A busca por "1" ou por "001" encontra a OS 1.

## 6. Banco em rede: local do arquivo

- O caminho do banco e as opções de backup ficam num **arquivo de configuração local** em `userData` (ex.: `config-local.json`), **fora do banco** (especificação §3). Cada computador tem o seu.
- **Primeira execução**:
  - Sem configuração local, usar o banco em `userData`, como hoje, para não quebrar quem já usa.
  - Se já existir um `jr-orcamentos.db` em `userData` com dados (o dono pode ter usado as Etapas 1–3), ele **continua sendo o banco**. Nada é apagado.
- **Escolher arquivo existente…**: abre o diálogo de arquivo. Valida que é um banco deste programa (tem a tabela `config`/`material` e `user_version` ≤ o atual). Grava o caminho e reabre o banco **sem reiniciar o programa**, ou reinicia o programa se for mais simples e confiável (**fica a critério de quem constrói**; dizer qual foi a escolha).
- **Criar banco novo numa pasta…** **[dono]**: escolhe a pasta e cria `jr-orcamentos.db` **a partir do banco atual**. Leva os materiais, produtos, acabamentos, fornecedores, categorias, preços e o histórico deles, equipe, empresa, logo, condições e toda a configuração. **Não leva orçamentos nem clientes**, que eram de teste, nem a pasta `anexos`. A **próxima OS volta para 1**. Depois passa a usar o banco novo. O banco antigo fica intacto onde estava. É assim que o dono começa a usar o sistema de verdade: "do zero, a 001 será criada".
- **Pasta inacessível** (computador do dono desligado ou rede fora):
  - na abertura, mostrar uma tela clara com o caminho, "Tentar de novo" e "Escolher outro arquivo…";
  - **nunca** criar um banco vazio no caminho configurado (o `new Database(caminho)` atual cria; isso precisa mudar para abrir **só se o arquivo existir**, exceto no "Criar banco novo");
  - erros de leitura e escrita durante o uso continuam como `Resposta {ok:false}`, com mensagem em pt-BR.
- O selo "Conectado" mostra que o banco está aberto. O caminho aparece como está gravado (ex.: `\\PC-JOSEVALDO\JR-Dados\jr-orcamentos.db`).
- As regras existentes continuam: `journal_mode=DELETE`, `busy_timeout` 5 s, gravações `BEGIN IMMEDIATE`, OS gerada dentro da transação, `versao` contra sobrescrita.

## 7. Backup

- **Formato**: uma cópia consistente do banco feita pela API de backup do SQLite (`db.backup(...)` do better-sqlite3), nunca uma cópia do arquivo aberto. Nome `jr-orcamentos AAAA-MM-DD HHmm.db`, com o sufixo `antes-de-restaurar` ou `antes-de-atualizar` quando for o caso. **[minha decisão]**
- **Pasta de backup**: escolhida em cada computador, salva no arquivo local. Padrão: `Documentos\Backups JR`. **[minha decisão]**
- **Backup automático diário**, ligado **por computador**. O dono liga só no computador dele, que fica sempre ligado **[dono]**. Ao abrir o programa, e depois de hora em hora enquanto ele estiver aberto, se não houver backup automático de hoje, faz um. Guarda os **30 mais recentes** automáticos e apaga os mais antigos. Os backups manuais e os "antes-de" não contam nos 30 e não são apagados.
- **Fazer backup agora**: faz o backup na pasta e mostra o nome do arquivo.
- **Restaurar um backup…**:
  1. Escolher o arquivo e validar que é um banco do programa.
  2. Confirmar com aviso forte: "Isto substitui todos os dados atuais pelos do backup de DD/MM/AAAA HH:mm. Feche o programa nos outros computadores antes."
  3. Fazer um backup "antes-de-restaurar".
  4. Substituir o conteúdo do banco atual, usando a API de backup no sentido inverso ou trocando o arquivo com o banco fechado.
  5. Reabrir. Se o backup tiver esquema antigo, aplicar as migrações.
- **Antes de migrar o esquema**: ao abrir um banco com `user_version` menor que o atual (e maior que 0), fazer um backup "antes-de-atualizar" na pasta de backup, ou ao lado do banco se a pasta não estiver configurada.
- O texto "último backup: …" vem do arquivo mais recente na pasta.

## 8. Instalador e atualização

- **electron-builder com NSIS**: atalho na área de trabalho e no menu Iniciar, nome "JR Orçamentos" e ícone a partir do logo JR.
  - `better-sqlite3` precisa de `asarUnpack` e do binário nativo para a versão do Electron em uso; o projeto já tem `@electron/rebuild`.
  - Sem assinatura de código: o README explica o aviso do SmartScreen ("Mais informações → Executar assim mesmo").
- Gerar o `.exe` no fim da etapa com um script `npm run instalador`. A versão do pacote vai para `1.0.0`. **[minha decisão]**
- **Atualizar sem perder dados**:
  - instalar o `.exe` novo por cima;
  - o banco e o arquivo local ficam fora da pasta do programa (`userData` / pasta compartilhada), então não são tocados;
  - as migrações rodam ao abrir, com backup antes (seção 7).
- **README.md em português**:
  - instalar;
  - **criar a pasta compartilhada no Windows**, porque ela ainda não existe **[dono]**: compartilhar a pasta no computador do dono com permissão de leitura e gravação para os outros 2; no computador do dono, usar "Criar banco novo numa pasta…" (começa sem orçamentos e sem clientes, na OS 001); nos outros 2, "Escolher arquivo existente…";
  - iniciar;
  - fazer backup e restaurar;
  - atualizar o programa;
  - o que fazer se aparecer "pasta inacessível".

## 9. Restrições que continuam valendo

- Tudo em pt-BR: valores como `R$ 1.234,56`, datas como `dd/mm/aaaa`, dinheiro em centavos e nenhuma conta de dinheiro na interface.
- Gravações via `escrever` (IMMEDIATE). Erros como `Resposta {ok:false}`. O renderer usa `chamar` e `tentar`.
- "Hoje" é a data local `AAAA-MM-DD` (`hojeLocal`). Datas com hora são ISO.
- Telas e PDFs novos: print com Playwright (Edge) comparado com o protótipo `e4-*`.
- CSS: regra de componente que estiliza `input` usa o mesmo seletor de tipo da regra geral (ex.: `.x input[type=search]`).
- Carga que falha mostra erro, não estado vazio. Botões assíncronos são protegidos contra clique duplo.

## 10. Pendências herdadas da Etapa 3 que esta etapa resolve

- `lerOrcamento` passa a devolver as datas de status (`aprovadoEm`, `entregueEm` e as demais), e o editor deixa de buscar `entregueEm` via `listarOrcamentos`. O PDF interno também precisa delas.
- `salvarOrcamento` deixa de gravar `status` no UPDATE. O status só muda por `mudarStatus`.
- Os testes da migração v3 em `banco.test.ts` deixam o `user_version` coerente, se esta etapa criar a migração v5 (provável: logo e outras chaves).
- `OpcoesAbrir` e `CLASSE_ST` saem dos módulos de tela para um módulo compartilhado de UI, se a tela de Relatórios precisar deles.
- O resto das pendências menores fica para depois, sem prioridade.

## 11. Fica a critério de quem constrói

- Divisão em tarefas, ordem e nomes de arquivos e funções, seguindo os padrões do código.
- Como a janela oculta monta os PDFs novos: reaproveitar o padrão `gerarPdfCliente` com novas rotas `#pdf-interno=<id>` e `#pdf-mes=<de>,<ate>`.
- A forma do CSV: separador `;`, UTF-8 com BOM e valores com vírgula decimal, para o Excel em pt-BR abrir direto. **[minha decisão, ajustável]** Ele sai com uma aba/arquivo por quadro ou um único arquivo com seções; escolher o mais simples que abra bem no Excel.
- Se a troca de banco reabre a conexão ou reinicia o programa (seção 6).

## 12. Pontos esclarecidos depois da revisão do design [minhas decisões]

1. **Material e acabamentos no gasto por fornecedor.**
   - O `calculado.material` de um item já inclui o custo dos **acabamentos**: as linhas deles têm `materialId: null` (`motor/item.ts`). Instalação e arte **não** entram nas linhas e ficam fora de Material.
   - No quadro por fornecedor, as linhas de acabamento formam a linha própria **"Acabamentos"**.
   - A diferença de arredondamento entre a soma das linhas e o `material` do item vai para a maior linha **com fornecedor** daquele item. Se não houver nenhuma, vai para "Sem fornecedor".
   - A soma do quadro = Material total, centavo por centavo (teste).
2. **Três computadores ao mesmo tempo.**
   - Relatórios e Início recarregam ao entrar na tela e não há atualização ao vivo. Basta isso para o uso da loja.
   - Restaurar continua só com o aviso forte ("Feche o programa nos outros computadores antes"), sem trava entre computadores.
3. **Banco mais novo que o programa.**
   - Ao abrir um banco com `user_version` maior que o deste programa, **não abrir**. Mostrar: "Este banco foi atualizado por uma versão mais nova do JR Orçamentos. Instale a versão nova neste computador." com "Tentar de novo".
   - O README orienta atualizar os 3 computadores juntos, primeiro o do dono.
4. **Falha de backup.**
   - Se a pasta de backup não existir ou não aceitar gravação, o backup automático **não trava** a abertura. Ele mostra um aviso (`informar`) com o motivo e tenta de novo na próxima hora.
   - O "Fazer backup agora" mostra o erro.
   - O "antes-de-atualizar" sem pasta válida grava ao lado do banco. Se isso também falhar, **não migra** e mostra o erro, porque migrar sem backup não é permitido.
5. **Pedidos antigos sem `aprovado_em`.**
   - Pedido em `producao`/`entregue` com `aprovado_em` nulo (dados anteriores à v4) usa `entregue_em`, e na falta dele a `data` do orçamento, como data de aprovação.
   - A mesma regra vale no Início (`numerosInicio`), para os números baterem.
6. **Restaurar e a numeração da OS.**
   - Depois de restaurar, a próxima OS fica igual ao **maior** entre a do backup e a do banco que estava em uso, para nunca repetir um número que já foi para um cliente.
   - O resto (logo, empresa, cadastros) volta ao que estava no backup.
7. **Orçamentos antigos no PDF interno.**
   - O snapshot salvo já guarda o `calculado` inteiro (linhas, encaixe, `ajustadoManualmente`).
   - Se faltar algum campo num orçamento antigo, o PDF mostra o que houver, sem a linha de cálculo, e **nunca recalcula** com os custos de hoje.
8. **Excel.** Só CSV (separador `;`, UTF-8 com BOM), num único arquivo com uma seção por quadro. Nenhuma biblioteca de `.xlsx`.
9. **Mudar mínimo ou arredondamento em Configurações.**
   - Vale para os orçamentos novos e para os que forem recalculados.
   - Os orçamentos salvos continuam com os valores congelados (já existe `valorMinimo` congelado).
   - Um editor aberto usa os valores novos na próxima vez que carregar o cadastro, como já acontece com os preços.
