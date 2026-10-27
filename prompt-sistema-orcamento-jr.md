# Sistema de Orçamentos — JR Comunicação Visual

## Contexto

Você vai criar um sistema de orçamentos para a **JR Comunicação Visual**, empresa de comunicação visual e gráfica rápida em Campo Grande-MS. Hoje os orçamentos são feitos manualmente num template do CorelDRAW: o cálculo é feito "de cabeça" ou em partes, sem padrão, e cada orçamento é montado à mão. O objetivo é substituir esse processo por um programa que **calcule o preço corretamente, gere um PDF profissional e guarde o histórico**.

Os orçamentos são enviados aos clientes pelo **WhatsApp**. O sistema será usado por **mais de uma pessoa da equipe, sem login**, apenas nos **computadores da empresa** (não precisa funcionar na internet nem no celular).

Toda a interface e todos os textos devem estar em **português do Brasil**, com valores em R$ (formato 1.234,56) e datas em dd/mm/aaaa.

## Princípio mais importante: nada fixo no código

**Nenhum preço, material, serviço, medida ou regra de negócio pode estar escrito diretamente no código.** Tudo precisa ser cadastrável e editável pela própria interface, por quem não sabe programar:

- cadastrar, editar e desativar serviços/produtos, materiais e acabamentos;
- alterar o custo de qualquer material (ex.: a lona subiu de preço);
- aumentar ou diminuir o valor da mão de obra;
- mudar a margem de lucro de um serviço;
- alterar ou cadastrar tamanhos de chapa, larguras de bobina e formatos de folha (ex.: começar a comprar chapa maior);
- alterar dados da empresa, logo, condições do orçamento, percentuais de entrada, validade, valor mínimo etc.;
- de preferência, ter um reajuste em massa (ex.: "aumentar 8% o custo de todos os materiais da categoria Adesivos").

Os dados iniciais (exemplos de materiais e serviços) devem entrar como um **cadastro inicial editável** (seed), nunca como constantes no código.

## Serviços que a empresa faz

Lona/banner, adesivo vinil, adesivo perfurado, placas (PVC, PS e similares), placas de sinalização, fachadas (sem instalação), plotagem, impressão em papel (cartão de visita, folheto/flyer, talão de pedido/bloco), camisetas e brindes.

**Não fazemos** (não precisa prever): ACM, letra-caixa, totem e envelopamento.

## Como o preço é formado

O preço é calculado assim: **custo do material + mão de obra + margem**, e os acabamentos entram como adicionais.

Cada serviço pode ser cobrado de um jeito diferente, e isso precisa ser configurável por serviço:

- **por m²** (ex.: lona, adesivo, placa);
- **por metro linear** (ex.: plotagem/impressão em bobina);
- **por unidade** (ex.: camiseta, brinde);
- **por milheiro / lote** (ex.: 1000 cartões, 5 talões de 100 folhas);
- **preço livre / manual**: hoje alguns serviços são cobrados "de cabeça". O sistema deve permitir lançar um item com descrição e valor digitados à mão, para os casos que não têm receita cadastrada.

### Produção própria × terceirizado (muito importante)

A empresa **terceiriza muitos serviços**. Por isso, todo produto/serviço tem uma **origem** configurável:

- **Terceirizado:** o custo base é o **preço pago ao fornecedor**, por m², por milheiro ou por unidade. O sistema soma a esse custo o que é feito internamente (arte, acabamento, aplicação/instalação, se houver) e a margem.
- **Produção própria:** o custo vem dos **materiais cadastrados**, com o valor pago no material e o tamanho dele (largura da bobina, tamanho da chapa, formato do papel etc.). A partir daí o sistema calcula o aproveitamento, soma mão de obra e acabamentos e aplica a margem.

Regras:

- O cadastro de produto tem um campo **"Origem: Terceirizado / Própria"**. A tela muda os campos conforme a escolha: preço do fornecedor para terceirizado, materiais com valor e tamanho para própria.
- Os **valores de terceirização são custo, não preço de venda**: a margem sempre é aplicada em cima.
- É preciso poder cadastrar **vários fornecedores**, com o preço de cada um, e escolher o fornecedor padrão de cada produto.
- Um produto pode **mudar de origem** no futuro (ex.: a empresa começa a produzir adesivo em casa) sem perder o histórico dos orçamentos antigos.
- Na versão interna do orçamento, mostrar a origem de cada item e o custo de terceirização.

**Custos de terceirização atuais** (cadastro inicial, todos editáveis):

| Produto | Custo terceirizado | Unidade |
|---|---|---|
| Adesivo brilho | R$ 26,00 | m² |
| Adesivo fosco | R$ 30,00 | m² |
| Adesivo transparente | R$ 30,00 | m² |
| Adesivo perfurado | R$ 46,00 | m² |
| Adesivo blackout | R$ 30,00 | m² |
| Lona brilho | R$ 31,00 | m² |
| Lona fosca | R$ 40,00 | m² |
| Lona backlight | R$ 45,00 | m² |
| Cartão de visita 4x4 (frente e verso) | R$ 65,00 | milheiro (1000 un.) |
| Cartão de visita 4x0 (só frente) | R$ 55,00 | milheiro (1000 un.) |
| Cartão de visita 4x4 (laminação fosca + verniz brilho) | R$ 110,00 | milheiro (1000 un.) |
| Panfleto 10x15 cm 4x0 | R$ 75,00 | 1000 un. |
| Camiseta sublimação total manga curta | R$ 30,00 | unidade |
| Camiseta sublimação total manga longa | R$ 40,00 | unidade |

Todo o resto é **produção própria**, calculado pelo valor e tamanho do material cadastrado.

Novos tamanhos e variações serão cadastrados com o tempo (ex.: outros tamanhos de panfleto). Por isso, cadastrar um novo produto terceirizado ou uma nova variação (tamanho, papel, acabamento) precisa ser **rápido e simples**, de preferência permitindo **duplicar** um produto existente e só trocar o tamanho e o preço.

### Estrutura sugerida (pode melhorar, mas mantenha a ideia)

**Materiais** — nome, categoria, fornecedor (opcional), custo e forma de compra:
- bobina (largura útil em cm + custo por metro linear ou por m²);
- chapa (largura × altura em cm + custo por chapa);
- folha/papel (formato de impressão + custo por folha);
- unidade/pacote (ex.: camiseta lisa, ilhós).
- percentual de perda/desperdício por material.

**Acabamentos** — ex.: ilhós, bastão, bainha, laminação, recorte eletrônico, verniz localizado, aplicação. Cada um com forma de cobrança própria (por unidade, por metro linear, por m², fixo) e custo editável.

**Mão de obra** — configurável por serviço: valor por m², por hora × tempo estimado, ou valor fixo.

**Serviço/produto** — é a "receita": quais materiais consome, qual mão de obra, quais acabamentos são opcionais ou obrigatórios, margem de lucro (%), forma de cobrança, prazo de entrega padrão e percentual de entrada padrão (50% ou 70%).

### Aproveitamento de material (obrigatório)

O sistema deve calcular o aproveitamento:

- **Bobina**: dadas as medidas da peça e a quantidade, calcular quantas cabem na largura útil (testando a peça girada), quantos metros lineares serão consumidos e quanto sobra.
- **Chapa**: quantas peças cabem por chapa (com rotação) e quantas chapas são necessárias. Se a peça for maior que a chapa, avisar e indicar quantas chapas/emendas seriam necessárias.
- **Papel**: quantas peças cabem por folha de impressão (imposição), considerando sangria e espaçamento configuráveis, e quantas folhas serão usadas.
- Mostrar um **desenho simples do encaixe** (esquema das peças sobre a bobina/chapa/folha) ajuda muito a conferir.
- Deixar configurável se a sobra é cobrada (ex.: cobrar a chapa inteira ou só a área usada + perda).

### Outras regras

- **Valor mínimo de R$ 50,00** (editável nas configurações), aplicado ao **total do orçamento, não a cada item**. Exemplo: se o cliente pede só um adesivo de recorte de R$ 20, o orçamento fica R$ 50. Se pede um adesivo de R$ 20 e um banner de R$ 200, nenhum item sobe e o total fica R$ 220. Quando o mínimo for aplicado, o sistema deve avisar na tela, e o atendente pode desligar o ajuste naquele orçamento.
- **Sem tabela de revenda.**
- **Instalação**: a empresa só instala **adesivos** (fachadas não). Quando houver instalação de adesivo, o valor é somado ao item e aparece **embutido no valor total**, não como linha separada no PDF.
- Permitir **ajuste manual** do preço final de um item (sobrescrever o valor calculado), registrando internamente que foi ajustado.
- Permitir **desconto** no orçamento (em R$ ou %).
- Opção de **arredondamento** do preço final (ex.: para o múltiplo de R$ 5 mais próximo), configurável.

## Orçamento

Cada orçamento tem:

- número sequencial automático (OS), com número inicial configurável;
- data;
- cliente (selecionado do cadastro ou cadastrado na hora): nome, CPF/CNPJ (opcional), telefone/WhatsApp, rua, número, bairro, cidade;
- quem da equipe fez o orçamento (escolher de uma lista de nomes, sem senha);
- itens: quantidade, descrição (gerada automaticamente a partir do serviço, medidas e acabamentos, mas editável), valor unitário e valor total;
- opção por item de **ocultar o valor unitário** no PDF (hoje alguns orçamentos mostram "*******" no lugar do unitário);
- opção de anexar/referenciar um documento de especificações (ex.: lista de placas com quantidades, tamanhos e materiais);
- total, **entrada (50% ou 70%, conforme o serviço, editável no orçamento)** e valor restante a pagar na retirada;
- prazo de entrega, validade, formas de pagamento e observações.

### Condições padrão (editáveis nas configurações)

- Só trabalhamos após a confirmação do sinal estipulado na Ordem de Serviço.
- Não fazemos devolução de valores em caso de cancelamento do pedido.
- Orçamento válido por 30 dias corridos.
- Limite de 4 alterações gratuitas na arte; acima disso, acréscimo de R$ 25,00 por alteração.

### Fluxo / status

1. Orçamento criado (aguardando).
2. Botão **"Aprovado"** → o orçamento passa para **"Em produção"**.
3. Marcar como **"Entregue"**.

Não precisa gerar ordem de serviço separada. Deve ser possível **duplicar um orçamento** (clientes que repetem pedido).

## PDF

Duas versões:

1. **Versão do cliente** — para enviar pelo WhatsApp. Contém logo, dados da empresa, dados do cliente, itens, total, entrada/restante, prazo de entrega, validade, formas de pagamento (incluindo a chave PIX) e as condições.
2. **Versão interna** — mostra o detalhamento: custo de material, aproveitamento, mão de obra, acabamentos, margem e lucro de cada item.

Para facilitar o envio pelo WhatsApp: botão para **salvar o PDF** e um botão que **abre o WhatsApp Web/Desktop** com o número do cliente e uma mensagem padrão já escrita (o PDF é anexado manualmente).

### Dados da empresa (valores iniciais, todos editáveis nas configurações)

- JR Comunicação Visual
- CNPJ: 20.471.622/0001-05
- WhatsApp: (67) 98137-3490
- E-mail: josevaldoal@hotmail.com
- Endereço: R. Luiz Bento, nº 142, Vila Popular — Campo Grande-MS
- PIX: 00063409119 — Josevaldo Bonfim da Silva
- Logo: upload pela tela de configurações.

## Clientes

Cadastro de clientes com busca rápida (nome, telefone ou documento) e histórico de todos os orçamentos de cada cliente.

## Relatórios

Com filtro por período:

- total orçado × total aprovado;
- taxa de fechamento (% de orçamentos aprovados);
- faturamento e lucro estimado (com base nos custos);
- serviços mais vendidos;
- clientes que mais compram;
- orçamentos por pessoa da equipe;
- lista de pedidos em produção e entregues.

Permitir exportar relatórios para Excel/CSV.

## Acompanhamento e alertas

- **Orçamentos parados:** uma lista na tela inicial com os orçamentos enviados há mais de X dias (configurável, ex.: 3 dias) que ainda não foram aprovados. Cada um tem um botão para chamar o cliente no WhatsApp com uma mensagem de retorno já escrita. A ideia é recuperar vendas esquecidas.
- **Aviso de validade:** ao abrir, duplicar ou aprovar um orçamento vencido (mais de 30 dias, configurável), o sistema avisa que os preços podem ter mudado e oferece **recalcular com os custos atuais**, mostrando a diferença.
- **Histórico de preço dos materiais:** toda alteração de custo de material fica registrada (data, valor antigo, valor novo). Na tela do material dá para ver esse histórico, de preferência com um gráfico simples.

## Interface

- Visual **clean, moderno e profissional**. **Não** copiar o estilo dos orçamentos antigos feitos no Corel (vermelho saturado, muitas caixas, tipografia pesada). Esses modelos antigos servem só como referência de **quais informações** aparecem, não de visual.
- As cores da marca são preto e vermelho: usar base neutra (branco/cinzas) com o vermelho só como cor de destaque.
- Tela de orçamento rápida de preencher: o atendente está no WhatsApp com o cliente e precisa responder rápido. Cálculo atualizado em tempo real enquanto digita medidas e quantidades.
- O mesmo vale para o PDF do cliente: limpo, bem diagramado e fácil de ler no celular.

### Janela "Adicionar produto ao orçamento" (layout obrigatório)

Para adicionar itens ao orçamento, use uma janela (modal) com este layout:

- **Título** no topo: "Adicione um produto ao orçamento", com botão de fechar (×).
- **Coluna da esquerda: grade de categorias com ícones.** São quadradinhos com um ícone simples e o nome embaixo, em 4 colunas. Clicar numa categoria filtra a lista da direita. As categorias também são cadastráveis e editáveis (nome, ícone e ordem). Categorias iniciais sugeridas para a JR: Adesivos, Lonas, Banners, Faixas, Placas/Chapas, Sinalização, Fachadas, Papéis/Impressão, Cartões, Talões/Blocos, Têxtil/Camisetas, Brindes, Plotagem e Serviços (mão de obra, instalação de adesivo, criação de arte). No rodapé dessa coluna fica o link "★ Ver favoritos".
- **Coluna da direita: busca e lista de produtos.**
  - Campo de busca no topo ("Digite o produto que deseja buscar"), filtrando enquanto digita. A busca não deve diferenciar acentos nem maiúsculas.
  - Tabela com colunas **Produto | Categoria | ★ | $**.
    - **★** marca e desmarca o produto como favorito, para os mais usados ficarem a um clique.
    - **$** mostra uma prévia rápida do preço base/custo do produto.
  - Exemplo de itens dentro de Adesivos: Vinil Adesivo Branco, Perfurado, Transparente, Recorte Eletrônico, Blackout, Jateado, Refletivo, Translúcido, Removível etc. Todos devem ser cadastráveis e editáveis, nada fixo.
- **Ao clicar num produto**, a janela mostra (ou abre em seguida) os campos daquele produto: quantidade, largura × altura (quando cobrado por m²/metro linear), acabamentos disponíveis e instalação de adesivo (quando aplicável). Mostra também o **preço calculado em tempo real** e o **aproveitamento**, com o botão "Adicionar ao orçamento".
- Atalhos para agilizar: abrir a janela com uma tecla, focar direto na busca, navegar pela lista com as setas e confirmar com Enter.
- A referência é só de **organização** (grade de categorias + busca + lista). O visual segue o estilo clean e profissional definido acima. Não copie ícones, marca ou elementos de outro software.

## Requisitos técnicos

- Não tenho preferência de tecnologia. Sugira a mais adequada e explique o porquê antes de começar. Tenho alguma familiaridade com JavaScript/Node.js.
- Deve ser um **programa desktop instalável no Windows**: um instalador (.exe) que instala o programa e cria atalho na área de trabalho e no menu Iniciar, como qualquer software. **Não** quero servidor, navegador nem terminal: abre com duplo clique e funciona sem internet.
- Os dados ficam num banco de dados local (um arquivo). Nas configurações, deve ser possível **escolher onde esse arquivo fica**. Assim, se mais de um computador precisar ver os mesmos orçamentos, basta apontar todos para a mesma pasta compartilhada da rede. Trate com segurança o caso de duas pessoas salvando ao mesmo tempo, e garanta que a numeração das OS nunca se repita.
- **Backup** fácil: botão de backup/restauração e backup automático periódico numa pasta escolhida.
- Gere o instalador ao final e explique como atualizar o programa sem perder os dados.
- Escreva **testes automatizados para os cálculos** (preço, aproveitamento, mínimo, entrada/restante), porque erros de cálculo custam dinheiro.
- README em português explicando como instalar, iniciar, fazer backup e restaurar.

## Arquivos de referência (na pasta do projeto)

Junto deste prompt, a pasta do projeto pode conter:

- **Logo** da empresa (PNG ou SVG): use no programa e no PDF.
- **Planilha de custos**: materiais (nome, categoria, custo, largura da bobina, tamanho da chapa, formato do papel, perda), mão de obra, acabamentos e margens. Use esses dados para montar o **cadastro inicial real**. Eles continuam editáveis depois, nunca fixos no código.
- **Print da janela "Adicionar produto"**: referência de organização da tela, como descrito na seção de interface.
- **Orçamentos antigos** (imagens): só para ver quais informações o orçamento precisa ter. **Não copie o visual.**

Antes de começar, liste o que encontrou na pasta. Se faltar a planilha de custos, me avise e use dados de exemplo claramente marcados como "EXEMPLO — ajustar".

## Orçamentos-gabarito (testes de preço)

São serviços reais com o preço que eu sei que está certo. Use cada um como **teste automatizado**: o sistema, com os custos cadastrados, tem que chegar no mesmo valor (aceitando uma pequena diferença de arredondamento). Se algum não bater, **não ajuste o teste para passar**. Me mostre a conta detalhada para descobrirmos juntos onde está a diferença (custo, aproveitamento, mão de obra ou margem).

Formato:

| Serviço | Medidas / quantidade | Material | Acabamentos / instalação | Preço correto |
|---|---|---|---|---|
| Ex.: Banner | 1,00 × 2,00 m — 1 un | Lona 440g | Bastão + cordão | R$ ___ |
| Ex.: Adesivo recorte | 0,50 × 0,30 m — 1 un | Vinil branco | Aplicação | R$ ___ |
| Ex.: Cartão de visita | 9 × 5 cm — 1000 un | Couché 300g, 4x4 | Verniz localizado | R$ ___ |
|  |  |  |  |  |
|  |  |  |  |  |

(Se a tabela estiver vazia ou a planilha trouxer os gabaritos, use a planilha.)

## Como quero que você trabalhe

1. Antes de escrever código, **faça as perguntas que ainda forem necessárias** e apresente um plano: tecnologia, estrutura de dados e telas.
2. Construa em etapas, começando pelo essencial: (1) cadastros de materiais/serviços/acabamentos + motor de cálculo com aproveitamento, (2) orçamento + PDF do cliente, (3) clientes e status, (4) PDF interno, relatórios e backup.
3. Ao final de cada etapa, me diga como testar e o que foi feito.
4. Monte o cadastro inicial com a planilha de custos. Faça os orçamentos-gabarito passarem antes de considerar o motor de cálculo pronto.
