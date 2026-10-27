# Especificação — Sistema de Orçamentos JR Comunicação Visual

Data: 27/10/2026
Base: `prompt-sistema-orcamento-jr.md` (requisitos completos) + decisões tomadas no brainstorming.
Este documento **complementa e corrige** o prompt. Onde houver conflito, vale este documento.

Legenda: **[dono]** = decidido pelo dono da empresa · **[decisão técnica]** = escolha do construtor, pode ser revista.

---

## 1. Intenção

A JR Comunicação Visual é uma empresa **familiar de 3 pessoas** (o dono e os pais) em Campo Grande-MS. Hoje os orçamentos são montados à mão num template do CorelDRAW, com a conta feita de cabeça, e a numeração das OS se repete (a OS 980 aparece em dois orçamentos diferentes). O sistema precisa:

1. **acertar o preço** sempre, do mesmo jeito que o dono calcula;
2. gerar um **PDF limpo** para mandar pelo WhatsApp em segundos;
3. **guardar o histórico** (clientes, orçamentos, preços de materiais).

### Objetivos
- Orçamento rápido: o atendente está no WhatsApp com o cliente, e o preço atualiza enquanto ele digita.
- Nenhuma regra ou preço fixo no código: tudo é cadastrável pela interface (ver prompt, "nada fixo no código").
- Funcionar em **mais de um computador da loja**, na mesma rede, vendo os mesmos dados.

### Fora do escopo (não fazer)
- ACM, letra-caixa, totem e envelopamento.
- Login ou senha, tabela de revenda, uso pela internet ou no celular.
- Ordem de serviço separada do orçamento.

### Anti-objetivos (seria um fracasso mesmo funcionando)
- Um sistema "de empresa grande", cheio de telas de configuração, para 3 pessoas. **Simplicidade vem antes de completude.**
- PDF com o visual dos orçamentos antigos do Corel (vermelho saturado, caixas, tipografia pesada).
- Calcular um preço diferente do que o dono cobraria e ninguém perceber. Por isso existem os gabaritos (seção 6).
- Perder dados ou repetir número de OS.

---

## 2. Tecnologia [decisão técnica]

| Peça | Escolha | Por quê |
|---|---|---|
| App desktop | **Electron** | Instalador .exe, abre com duplo clique, sem navegador nem servidor. JavaScript, que o dono já conhece um pouco. |
| Interface | **React + TypeScript** | TypeScript evita erros bobos em contas de dinheiro. |
| Banco | **SQLite** (`better-sqlite3`), um arquivo | O arquivo pode ficar numa pasta compartilhada da rede. |
| PDF | `webContents.printToPDF` do Electron | O PDF sai do mesmo HTML/CSS da tela, sem biblioteca extra. |
| Testes | **Vitest** | Testa o motor de cálculo e os gabaritos. |
| Instalador | **electron-builder (NSIS)** | Cria atalho na área de trabalho e no menu Iniciar. Atualizar = instalar por cima, sem perder os dados. |

- **Dinheiro em centavos (inteiros)** em todo o sistema. Só se formata como R$ 1.234,56 na tela e no PDF.
- O **motor de cálculo é um módulo puro** (sem banco nem tela): recebe os dados cadastrados + o item e devolve o preço e o detalhamento. É ele que os testes exercitam.

---

## 3. Rede, concorrência e backup

**[dono]** Todos os computadores ficam na loja, na mesma rede.

- O arquivo `.db` fica numa **pasta compartilhada do Windows** em um dos computadores. Cada computador aponta para ela em Configurações. O caminho fica num arquivo de configuração local, fora do banco.
- **[decisão técnica]** SQLite em pasta de rede funciona bem com poucos usuários e gravações curtas, mas não é à prova de tudo. Mitigações:
  - `journal_mode=DELETE` (o WAL não funciona em pasta de rede) e `busy_timeout` de cerca de 5 s;
  - toda gravação numa transação curta `BEGIN IMMEDIATE`;
  - **número da OS gerado dentro da transação de salvar** (`UPDATE contador SET n = n + 1 RETURNING n`), garantindo que nunca se repete;
  - **conflito de edição**: cada orçamento tem um campo `versao`. Se outra pessoa salvou antes, o programa avisa e não sobrescreve em silêncio.
- Se a pasta estiver inacessível (computador principal desligado), o programa mostra uma mensagem clara com o caminho e um botão "Tentar de novo". Não trava nem cria um banco vazio no lugar.
- **Backup**: botão "Fazer backup agora" e "Restaurar"; **backup automático diário** numa pasta escolhida, com os últimos 30 guardados; também um backup antes de toda restauração e de toda atualização do esquema do banco.

---

## 4. Como o preço é formado

### 4.1 Regra central [dono]

> **Preço = custo do material (com aproveitamento e acabamentos) + mão de obra**
> **Mão de obra = % sobre o custo do material.** A mão de obra **é** o lucro, e não existe margem separada.

- O % de mão de obra é definido **por produto**, e o atendente pode alterar em cada item do orçamento.
- [dono] **Não existe um % médio**: o mesmo banner pode sair a R$ 200/m², e um painel a R$ 180/m², conforme o caso. Por isso o item aceita os dois sentidos: digitar o **%**, ou digitar o **preço final (ou R$/m²)** e ver o % resultante. O PDF interno mostra os dois.
- Seed sem gabarito [decisão técnica, marcado "estimado — conferir"]:
  - **Banner** (lona brilho + bastão + cordão): **285%**, calibrado para 1×1 m com bastão em cima e embaixo ≈ R$ 200;
  - **Painel** (lona enrolada na estrutura de ferro, receita em 4.8): **200%**, calibrado para 3×1 m ≈ R$ 180/m²;
  - demais produtos: **100%**.
- **[dono]** Normalmente a mão de obra é igual ao material ou bem maior (de 100% a 465% nos gabaritos).
- Nos relatórios e no PDF interno, **"lucro" = mão de obra**. Tinta, depreciação etc. só entram se estiverem cadastrados como custo.

### 4.2 Origem do custo
- **Terceirizado**: o custo é o preço do fornecedor (por m², milheiro/lote ou unidade). A tabela inicial está no prompt. Vários fornecedores por produto, com um padrão.
- **Produção própria**: o custo vem dos materiais cadastrados + o aproveitamento.
- **Terceirizado vendido por lote fechado** [dono]: a gráfica fornecedora não vende quantidade quebrada. Cada produto terceirizado por lote tem uma **tabela de lotes** (quantidade → custo do fornecedor, prazo do fornecedor em dias úteis, % de mão de obra do lote). No orçamento, a quantidade é **escolhida entre os lotes cadastrados**. Para outra quantidade, usa-se mais de um item ou o item de preço livre. O prazo do lote sugere o prazo de entrega do orçamento.
  - Seed — panfletos (prazo 3 dias úteis):

    | Formato | 1.000 | 2.500 | 5.000 | 10.000 | 15.000 | 20.000 | 30.000 |
    |---|---|---|---|---|---|---|---|
    | 10×15 4x0 | 75 | 125 | 210 | 390 | 700 | 860 | 1.180 |
    | 10×20 4x0 | 120 | 220 | 420 | 640 | 870 | 1.100 | 1.450 |
    | 15×21 4x0 | 125 | 225 | 390 | 750 | 1.100 | 1.400 | 2.150 |
    | 20×21 4x0 | 230 | 435 | 700 | 1.250 | 1.740 | 2.300 | 3.250 |
    | 10×15 4x4 | 120 | 165 | 285 | 520 | 780 | 980 | 1.400 |

  - Seed — cartões 9×5 (prazo 5 dias úteis, lote de 1.000): 4x0 R$ 55, **4x1 R$ 60**, 4x4 R$ 65. Os demais cartões e camisetas seguem a tabela do prompt.
  - % de mão de obra dos lotes de panfleto: 100% "estimado — conferir" [decisão técnica], editável por lote.
- **Itens terceirizados como ingrediente de receita**: um produto de produção própria pode usar um item terceirizado como material (ex.: adesivo impresso na placa de PVC, lona no cavalete). Ele entra **por área da peça, sem % de perda e sem largura de bobina**, como nos gabaritos 6 e 7. [decisão técnica, deduzida dos gabaritos]
- Um produto pode mudar de origem sem afetar orçamentos antigos, porque cada item **congela** no orçamento o custo e o detalhamento usados.

### 4.3 Materiais de produção própria (cadastro inicial)

| Material | Forma | Custo |
|---|---|---|
| Chapa PVC 2×1 m | chapa 200×100 cm | **R$ 69,90** (preço da caixa com 7) — padrão. Guarda também o avulso R$ 95,00. [decisão técnica: caixa como padrão] |
| Vinil recorte azul comercial | bobina 120 cm | R$ 26,00/m |
| Vinil recorte verde comercial | bobina 120 cm | R$ 26,67/m (comprado 450 cm por R$ 120) |
| Vinil refletivo preto | bobina 120 cm | R$ 65,00/m (150 cm por R$ 97,50) |
| Vinil refletivo branco | bobina 120 cm | R$ 68,75/m (320 cm por R$ 220) |
| Vinil refletivo vermelho | bobina 120 cm | R$ 66,67/m (150 cm por R$ 100) |
| Vinil prismático vermelho / branco | bobina 120 cm | R$ 150,00/m |
| Papel matte A4 (Canon) | folha A4 | R$ 1,00/folha (pacote de 50 entre R$ 35 e R$ 50; usado o maior, campo editável) |
| Papel 230g A4 (cartão) | folha A4 | R$ 0,872/folha (9 folhas = R$ 7,85) |
| Papel adesivo A4 | folha A4 | R$ 2,295/folha (10 = R$ 22,95) |
| Barra de ferro (cavalete) | barra 6 m | R$ 35,00/barra |
| Parafusos / fixação (cavalete) | unidade | R$ 2,00 por cavalete (estimado) |

- **Cadastro por compra**: o material da bobina pode ser lançado como "comprei X cm por R$ Y", e o sistema calcula o R$/metro. Toda mudança de custo entra no **histórico de preço** (data, valor antigo, valor novo, gráfico simples).
- **Perda padrão**: 10% nos materiais de bobina, editável por material. [decisão técnica]

### 4.4 Máquinas (custo por uso) [estimado, editável]

| Máquina | Custo |
|---|---|
| Canon G6010: tinta | R$ 0,50 por folha A4 impressa |
| Canon G6010: depreciação | R$ 0,20 por folha A4 impressa |
| Plotter de recorte: depreciação/lâmina | R$ 0,30 por folha A4 cortada |

Esses valores entram como custo de material (antes da mão de obra).

### 4.5 Acabamentos (custo de material, estimado para mais, editável) [dono: estimar sempre para mais]

| Acabamento | Cobrança | Custo |
|---|---|---|
| Ilhós (latão c/ arruela) | por unidade. Sugestão automática: 1 a cada 50 cm do contorno | R$ 0,25 |
| Bastão (madeira/PVC + ponteiras) | por metro de largura | R$ 9,00/m |
| Cordão | fixo por peça | R$ 3,00 |
| Bainha | por metro de contorno | R$ 1,50/m |
| Laminação A4 | por folha A4 | R$ 1,50 |

- Os acabamentos são **opcionais**, marcados no item quando o cliente pede.
- **[decisão técnica]** O custo do acabamento entra na base do material, e a mão de obra (%) é aplicada sobre ela.

### 4.6 Instalação e arte [dono]
- Cobradas **de cabeça, conforme o caso** → campos de valor manual no item: **"Instalação (R$)"** (só aparece em produtos de adesivo) e **"Arte (R$)"**.
- A instalação entra **embutida no valor do item** no PDF do cliente. A arte também. [decisão técnica: a arte também embutida; no PDF interno as duas aparecem separadas]
- Esses valores **não** recebem o % de mão de obra, porque já são mão de obra.

### 4.7 Aproveitamento

- **Bobina** [dono]: cobra a **largura inteira** × metros lineares consumidos + % de perda. Testa a peça normal e girada e escolhe a que consome menos metro.
- **Chapa** [dono]: o padrão é **custo da chapa ÷ peças que cabem nela** × quantidade de peças (ex.: 60×40 → 6 por chapa → R$ 11,65 cada). O item tem uma chave manual **"Cobrar chapa inteira"** (desligada por padrão), que cobra chapas inteiras. Se a peça for maior que a chapa, o sistema avisa, indica quantas chapas e emendas seriam necessárias e **cobra as chapas inteiras usadas** (a sobra de uma peça emendada raramente é reaproveitável). [decisão técnica]
  - *Isto substitui a regra automática dos "50%" discutida antes: o gabarito da placa 60×40 a R$ 60 mostrou que o dono cobra a fração.*
- **Folha A4** (Canon): imposição com sangria e espaçamento configuráveis (padrão [decisão técnica]: sangria 0, espaço 0 para cartão; espaço 0,4 cm + margem de 1 cm para adesivo com contorno). Calcula as peças por folha, testando a rotação, e as folhas necessárias.
- **Barra (ferro)**: metros necessários ÷ 6 m. Cobra a **fração** de barra usada (como no gabarito: 1 barra + 1 m de outra).
- Mostrar um **desenho simples do encaixe** (SVG) para bobina, chapa e folha.

### 4.8 Produtos com receita (vários materiais)
Um produto pode consumir vários materiais, cada um com uma **regra de quantidade** baseada na medida pedida:
- fixa (ex.: 1 jogo de parafusos);
- área (largura × altura × faces);
- perímetro ((L + A) × 2 × faces);
- com arredondamento opcional (ex.: arredondar para cima ao metro inteiro).

Exemplo — **Cavalete** (medida livre, abre com **70×100** pré-preenchido [dono: medida varia, mas 70×100 é o que mais sai]):
- Lona brilho (terceirizada R$ 31/m²): L × A × 2 faces;
- Ferro: perímetro × 2 faces, **arredondado para cima ao metro inteiro** (6,8 m → 7 m) [decisão técnica, para bater com o gabarito];
- Parafusos: R$ 2,00 fixo.

Exemplo — **Painel** [dono: "adiciono a medida e já calcula tudo"; é um produto só — a lona é sempre enrolada e esticada em volta da estrutura de ferro]. O atendente digita **largura × altura** e o sistema calcula sozinho:
- **Lona brilho** (R$ 31/m², o mesmo cadastro da lona): (L + 2 × sobra) × (A + 2 × sobra), com **sobra de 10 cm por lado** para dobrar na estrutura;
- **Ferro** (barra de 6 m, R$ 35, o mesmo cadastro da barra): perímetro + **travessas verticais a cada 100 cm** (quantidade = arredondar para cima(L ÷ 1,00) − 1, cada uma com a altura A). Cobra a fração de barra usada;
- **Fixação** (rebites/parafusos): R$ 0,50 por metro de ferro (estimado);
- Mão de obra: **200%**, editável.
- A sobra, o espaçamento das travessas e o custo da fixação são **parâmetros da receita**, editáveis na tela do produto, sem programar. [decisão técnica: valores iniciais]

Conta de exemplo (3,00 × 1,00 m):

| | Conta | Custo |
|---|---|---|
| Lona | 3,20 × 1,20 = 3,84 m² × 31 | R$ 119,04 |
| Ferro | perímetro 8 m + 2 travessas × 1 m = 10 m → 10/6 barra × 35 | R$ 58,33 |
| Fixação | 10 m × 0,50 | R$ 5,00 |
| **Material** | | **R$ 182,37** |
| **Preço** (200%) | 182,37 × 3 | **R$ 547 (≈ R$ 182/m²)** |

### 4.8.1 Tudo conversa entre si
Requisito central: **cada custo existe em um lugar só**, e todo o resto aponta para ele.
- Lona, ferro, chapa, papel, vinil, acabamentos e máquinas são cadastrados **uma vez**. Banner, cavalete, painel e placa **referenciam** esses cadastros; nenhum copia o valor.
- Mudou o preço da lona ou da barra de ferro → **todos** os produtos que usam esse material recalculam no próximo orçamento, e a mudança entra no histórico do material.
- O reajuste em massa por categoria afeta todas as receitas que usam aqueles materiais.
- A tela do material mostra **"Usado em:"** com a lista de produtos que dependem dele, e não deixa excluir um material em uso (apenas desativar).
- Os **orçamentos já salvos não mudam**: guardam a foto do custo daquele dia. Só mudam se o atendente usar "Recalcular com custos atuais", que mostra a diferença antes de aplicar.
- Relatórios, PDF interno e lucro usam essa mesma foto do custo, então os números batem entre todas as telas.

### 4.9 Faixas de quantidade (gráfica própria) [dono]
"Quanto mais pede, leve redução no unitário; quanto menos, maior." Cada produto pode ter uma **tabela de faixas** com o % de mão de obra por faixa. Exemplo inicial (cartão na Canon, estimado):

| Quantidade | % mão de obra | Preço aprox. | Unitário |
|---|---|---|---|
| até 100 | 465% | R$ 80 | 0,80 |
| 101 a 250 | 420% | ~R$ 140 (200 un) | 0,70 |
| 251 ou mais | 355% | ~R$ 300 (500 un) | 0,60 |

- **Sem saltos para baixo na troca de faixa** [decisão técnica]: o preço de uma quantidade nunca fica menor que o preço da maior quantidade da faixa anterior (ex.: 101 cartões nunca custam menos que 100).
- **Sugestão de quantidade**: se as folhas usadas comportam mais peças, mostrar "com as mesmas 9 folhas saem 108", com um botão para ajustar a quantidade.
- **Aviso de terceirização** [decisão técnica, opcional]: se o mesmo produto terceirizado sair mais barato, avisar.

### 4.10 Regras do total
- **Valor mínimo R$ 50,00 no total do orçamento** (não por item). Aviso na tela, e o atendente pode desligar o ajuste naquele orçamento.
  - [decisão técnica] Ordem do total: soma dos itens → desconto → **mínimo** → entrada/restante sobre o valor final. Os itens não mudam. No PDF do cliente, o ajuste aparece como uma linha de totais, "Valor mínimo do pedido". No PDF interno e no lucro, a diferença conta como mão de obra.
- **Arredondamento** [decisão técnica]: o total de cada item é arredondado para o **R$ 1,00 mais próximo** (configurável: nenhum, R$ 1, R$ 5).
- Ajuste manual do preço do item (fica registrado internamente), desconto no orçamento (R$ ou %).
- **Entrada**: padrão por produto (50%, ou 70% para camisetas [baseado no orçamento antigo]); o orçamento usa o maior % entre os itens e pode ser editado.

---

## 5. Cadastro inicial (seed)
Tudo entra como dados editáveis, nunca como constantes: terceirizados (tabela do prompt), materiais (4.3), máquinas (4.4), acabamentos (4.5), produtos dos gabaritos com o % calibrado (seção 6), categorias do prompt, condições padrão, dados da empresa e logo (`Logo JR.png`).
- **Equipe**: 3 nomes, editáveis. [decisão técnica: semear "Josevaldo" e dois nomes "EXEMPLO — ajustar"]
- O que for estimativa fica marcado no cadastro como **"estimado — conferir"**.

---

## 6. Orçamentos-gabarito (testes automáticos)
Cada um vira um teste. Tolerância: ±R$ 1,00. **Se um não bater, não se ajusta o teste: mostra-se a conta detalhada.**
O % de mão de obra do seed foi calibrado a partir destes casos, então o teste confere **o material, o aproveitamento e o arredondamento**. O % em si é decisão do dono.

| # | Serviço | Entrada | Material esperado | Mão de obra (seed) | Preço |
|---|---|---|---|---|---|
| 1 | Cartão 4x0 terceirizado | 1000 un | R$ 55,00 | 118,2% | **R$ 120** |
| 2 | Cartão 4x4 terceirizado | 1000 un | R$ 65,00 | 100% | **R$ 130** |
| 3 | Camiseta sublimação manga curta | 38 un | R$ 30,00/un | 66,7% | **R$ 50/un = R$ 1.900** |
| 4 | Camiseta sublimação manga longa | 9 un | R$ 40,00/un | 62,5% | **R$ 65/un = R$ 585** |
| 5 | Orçamento 3+4 | entrada 70% | — | — | **Total R$ 2.485, entrada R$ 1.739,50, restante R$ 745,50** |
| 6 | Placa PVC 60×40 + adesivo impresso brilho | 1 un | 69,90÷6 = 11,65 + 0,24 m²×26 = 6,24 → **R$ 17,89** | 235% | **R$ 60** |
| 7 | Cavalete F/V 70×100 | 1 un | ferro 7 m = 35 + 5,83 = 40,83; lona 1,40 m² × 31 = 43,40; parafusos 2,00 → **R$ 86,23** | 190% | **R$ 250** |
| 8 | Cartão de visita Canon 9×5, papel 230g | 100 un | 12/folha → 9 folhas × (0,872 + 0,50 + 0,20) → **R$ 14,15** | 465% | **R$ 80** |
| 9 | Adesivo com corte de contorno até 6×6, A4 | 50 un | 12/folha → 5 folhas × (2,295 + 0,50 + 0,20 + 0,30) → **R$ 16,48** | 265% | **R$ 60** |
| 10 | Mínimo | 1 adesivo de R$ 20 | — | — | **R$ 50** (com aviso) |
| 11 | Mínimo não aplicado | adesivo R$ 20 + banner R$ 200 | — | — | **R$ 220** |

Testes de receita (conferem a conta de material, não o preço de venda, que é estimado): **painel 3,00 × 1,00 m → material R$ 182,37** (4.8); e o teste de integração **"subir o custo da lona altera banner, cavalete e painel, mas não altera um orçamento já salvo"**.

Pendentes (não viram teste até ter os dados): cartão 4x4 com **verniz localizado** (R$ 220/1000: falta o custo do fornecedor) e **talão** 10×15 com 100 folhas em sulfite (5 un = R$ 200: faltam o custo do sulfite e da blocagem).

---

## 7. Orçamento, clientes, status
Conforme o prompt: OS sequencial (número inicial configurável), cliente do cadastro ou na hora, quem fez, itens com descrição automática editável, ocultar unitário (mostra "—"), anexo de especificação (caminho do arquivo copiado para uma pasta junto ao banco), total/entrada/restante, prazo, validade, pagamento, observações.
- Status: **Aguardando → Aprovado/Em produção → Entregue** (mais "Cancelado/Perdido" [decisão técnica], para a taxa de fechamento fazer sentido).
- Duplicar orçamento. Cada item guarda uma **cópia congelada** do custo e do detalhamento. Ao abrir, duplicar ou aprovar um orçamento vencido, o programa oferece **recalcular com os custos atuais** e mostra a diferença.
- Clientes: busca sem acento e sem diferenciar maiúsculas (nome, telefone, documento), com histórico.

---

## 8. Telas

### 8.1 Visual [dono]
**Estilo B · "Preto sóbrio"** (escolhido no navegador): base branca e cinza, texto preto, **cores do logo (ciano, magenta, amarelo, preto)** só em detalhes, como a faixa CMYK inclinada e um destaque pontual. **Nada** do vermelho e das caixas dos orçamentos antigos. Fonte sem serifa limpa (Inter ou Segoe UI).

### 8.2 Lista de telas
1. **Início**: botão "Novo orçamento", **orçamentos parados** há mais de X dias com botão do WhatsApp, pedidos em produção.
2. **Orçamento** (tela principal): cliente, itens, totais ao vivo, aviso de mínimo, botões "Salvar", "PDF do cliente", "PDF interno", "WhatsApp" e "Aprovado".
3. **Janela "Adicione um produto ao orçamento"**: layout obrigatório do prompt (grade de categorias com ícones em 4 colunas, busca sem acento, tabela Produto | Categoria | ★ | $, favoritos). Ao escolher o produto: quantidade, medidas, acabamentos, instalação/arte, % de mão de obra, **preço ao vivo e desenho do encaixe**. Atalhos: tecla para abrir (sugestão: **F2**), foco na busca, setas e Enter. Ícones: conjunto livre (ex.: Lucide), nada copiado de outro software.
4. **Orçamentos** (lista + filtros + status) e **Clientes**.
5. **Cadastros**: Produtos (com "Duplicar"), Materiais (com histórico e gráfico), Acabamentos, Máquinas, Fornecedores, Categorias, Equipe. Reajuste em massa por categoria (%).
6. **Relatórios** (prompt) com exportação para CSV/Excel.
7. **Configurações**: empresa, logo, PIX, condições, mínimo, arredondamento, dias para "parado", validade, número inicial da OS, **local do banco**, backup.

### 8.3 PDF
- **Cliente**: estilo B, uma página A4 legível no celular (logo, dados da empresa, cliente, itens, total/entrada/restante, prazo, validade, PIX, condições).
- **Interno**: por item, a origem, o custo de cada material, o aproveitamento, os acabamentos, a instalação/arte, o % e o valor da mão de obra (= lucro), e os ajustes manuais.
- O botão WhatsApp abre `https://wa.me/55<número>?text=<mensagem>` (o app ou o Web). O PDF é anexado à mão. Nome do arquivo: `Orcamento-<OS>-<cliente>.pdf`.

---

## 9. Etapas de construção (prompt, mantido)
1. Cadastros + motor de cálculo com aproveitamento + **gabaritos 1–11 passando**.
2. Orçamento + PDF do cliente.
3. Clientes e status, alertas.
4. PDF interno, relatórios, backup, instalador, README.

Ao fim de cada etapa: o que foi feito e como testar.

---

## 10. Deixado ao construtor
- A estrutura exata das tabelas do banco, a organização das pastas do código e os nomes internos.
- O algoritmo de encaixe (basta testar normal e girado; não precisa de otimização avançada).
- Os detalhes de layout dentro do estilo B.
- A biblioteca de gráficos (algo leve).
