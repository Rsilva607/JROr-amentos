# JR Orçamentos

Programa de orçamentos da JR Comunicação. Funciona em até 3 computadores ao mesmo tempo, todos usando o **mesmo banco de dados**, que fica numa pasta compartilhada no computador do Josevaldo.

Este guia mostra, passo a passo, como instalar, ligar os 3 computadores, fazer backup e atualizar.

---

## 1. Instalar o programa (em cada um dos 3 computadores)

1. Copie o arquivo **`JR Orçamentos Setup 1.0.0.exe`** para o computador (pen drive, e-mail ou rede).
2. Dê dois cliques nele.
3. O Windows pode mostrar uma tela azul: **"O Windows protegeu o computador"**. Isso acontece porque o programa não tem assinatura paga da Microsoft. Ele é seguro. Clique em **Mais informações** e depois em **Executar assim mesmo**.
4. Siga as telas do instalador (pode deixar a pasta que ele sugere) e clique em **Instalar**.
5. Ao terminar, aparece o atalho **JR Orçamentos** na área de trabalho e no menu Iniciar. Dê dois cliques nele para abrir.

---

## 2. Criar a pasta compartilhada (só no computador do Josevaldo, uma vez)

Esta é a pasta onde ficará o banco de dados. Os outros 2 computadores vão acessá-la pela rede.

1. Abra o Explorador de Arquivos e crie uma pasta chamada **`JR-Dados`**, por exemplo dentro de `C:\`.
2. Clique nela com o botão direito e escolha **Propriedades**.
3. Abra a aba **Compartilhamento** e clique em **Compartilhamento avançado…**.
4. Marque **Compartilhar esta pasta** e clique em **Permissões**.
5. Selecione o usuário que vai usar a pasta (ou **Todos**, se a rede da loja é só de vocês) e marque **Leitura** e **Alterar** na coluna **Permitir**. Clique em **OK** nas janelas.
6. Na aba **Segurança** da mesma janela de Propriedades, confirme que esse usuário também pode **Modificar** a pasta. Se não puder, clique em **Editar…**, adicione o usuário e marque **Modificar**.
7. Anote o **nome deste computador**: clique em **Iniciar**, digite **"nome do computador"** e abra a opção **Exibir o nome do seu PC**. Você vai precisar dele no passo 4. Vamos chamá-lo de `<computador do Josevaldo>`.

> Dica: para os outros computadores enxergarem este, ele precisa estar ligado e na mesma rede (mesmo Wi-Fi ou cabo do roteador da loja).

---

## 3. Criar o banco no computador do Josevaldo (uma vez)

1. Abra o **JR Orçamentos**.
2. No menu da esquerda, clique em **Configurações** e abra a aba **Banco de dados e backup**.
3. Clique em **Criar banco novo numa pasta…** e confirme **Escolher a pasta**.
4. Escolha a pasta **`JR-Dados`** que você compartilhou.
5. O programa cria o arquivo **`jr-orcamentos.db`** nessa pasta e **reinicia sozinho**.

O banco novo leva tudo o que você já cadastrou aqui (materiais, produtos, acabamentos, fornecedores, preços, equipe, dados da empresa, logo e configurações). Ele **começa sem orçamentos e sem clientes**, e o primeiro orçamento será a **OS 001**. O banco antigo continua guardado no lugar onde estava, sem ser apagado.

---

## 4. Ligar os outros 2 computadores ao banco

Faça isto em cada um dos outros 2 computadores. O computador do Josevaldo precisa estar ligado.

1. Abra o **JR Orçamentos**.
2. Vá em **Configurações**, aba **Banco de dados e backup**.
3. Clique em **Escolher arquivo existente…** e confirme **Escolher o arquivo**.
4. Na janela que abrir, digite na barra de endereço:

   `\\<computador do Josevaldo>\JR-Dados\jr-orcamentos.db`

   (troque `<computador do Josevaldo>` pelo nome anotado no passo 2) e abra o arquivo.
5. O programa reinicia e já mostra os mesmos dados do computador do Josevaldo. Se o Windows pedir **usuário e senha**, use o usuário e a senha do Windows do computador do Josevaldo.

A partir daqui, os 3 computadores usam o mesmo banco. Um orçamento feito num computador aparece nos outros quando você abre a tela de novo.

---

## 5. Backup

O backup é uma cópia de segurança do banco. Em **Configurações → Banco de dados e backup**:

- **Backup automático**: ligue a opção **"Fazer backup automático todo dia neste computador"** **somente no computador do Josevaldo**, que fica sempre ligado. Os outros 2 computadores não precisam disso. O programa faz um backup por dia e guarda os últimos 30.
- **Fazer backup agora**: faz uma cópia na hora e mostra o nome do arquivo. Use antes de mudanças grandes.
- **Abrir pasta de backup**: abre a pasta onde as cópias ficam. A pasta padrão é **Documentos → Backups JR**. Para trocar, clique em **Escolher pasta…**.
- Uma vez por mês, copie a pasta de backup para um **pen drive ou HD externo**. Backup que fica só no mesmo computador não protege se o computador estragar.

### Restaurar um backup

Use só se os dados foram perdidos ou estragados.

1. **Feche o programa nos outros 2 computadores.**
2. No computador do Josevaldo, vá em **Configurações → Banco de dados e backup** e clique em **Restaurar um backup…**.
3. Escolha o arquivo de backup e confirme. O programa avisa que **todos os dados atuais serão trocados** pelos do backup.
4. Antes de trocar, o programa faz sozinho um backup chamado **"antes-de-restaurar"**, para você poder voltar atrás.
5. O programa reinicia. Depois, abra de novo nos outros computadores.

O número da próxima OS nunca volta para trás: ele fica no maior entre o do backup e o do banco que estava em uso, para não repetir um número já entregue a um cliente.

---

## 6. Atualizar o programa

Quando houver uma versão nova (um `.exe` novo):

1. Instale **nos 3 computadores**, **começando pelo do Josevaldo**. Feche o programa antes.
2. Dê dois cliques no `.exe` novo e siga as telas. Ele instala **por cima** do antigo.
3. Seus dados **não são apagados**: o banco fica na pasta `JR-Dados` e a configuração do computador fica fora da pasta do programa.
4. Se a versão nova mudar o banco, o programa faz um backup chamado **"antes-de-atualizar"** antes de mexer em qualquer coisa.

Atualize os 3 computadores no mesmo dia. Depois que o primeiro atualiza o banco, os que ainda estiverem na versão antiga não conseguem abri-lo (veja o item abaixo).

---

## 7. Se aparecer um aviso ao abrir

### "Banco de dados indisponível" (ou "inacessível")

O programa não achou o arquivo do banco. Não se preocupe, nada foi perdido. Faça nesta ordem:

1. Veja se o **computador do Josevaldo está ligado** e se este computador está na **mesma rede**.
2. Confira se a pasta `JR-Dados` continua compartilhada (passo 2).
3. Clique em **Tentar de novo**.
4. Se o banco mudou de lugar, clique em **Escolher outro arquivo…** e aponte para `jr-orcamentos.db`.

O programa **nunca cria um banco vazio** no lugar do banco que sumiu, justamente para ninguém trabalhar sem querer num banco errado.

### "Este banco foi atualizado por uma versão mais nova do JR Orçamentos. Instale a versão nova neste computador."

Outro computador já foi atualizado e este ainda está na versão antiga. Instale o `.exe` novo neste computador (passo 6) e clique em **Tentar de novo**.

### "A configuração deste computador está danificada"

O arquivo de configuração só deste computador estragou. Clique em **Escolher outro arquivo…** e aponte de novo para `\\<computador do Josevaldo>\JR-Dados\jr-orcamentos.db`. Os dados da loja não são afetados.

---

## 8. Desinstalar

Pelo Windows: **Configurações do Windows → Aplicativos → JR Orçamentos → Desinstalar**. Isso remove só o programa. O banco (na pasta `JR-Dados`) e os backups **continuam onde estão**.

---

## Para quem desenvolve

```
npm install          # instala as dependências
npm run dev          # abre o programa em modo de desenvolvimento
npm test             # roda os testes
npm run instalador   # gera dist\JR Orçamentos Setup 1.0.0.exe
```

Os dados deste computador (configuração local) ficam em `%APPDATA%\JR Orçamentos`. Instalações que já tinham dados na pasta antiga `%APPDATA%\jr-orcamentos` continuam usando essa pasta, para não perder nada.
