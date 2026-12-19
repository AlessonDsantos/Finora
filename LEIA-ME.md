# Finora

App de finanças para descobrir para onde o dinheiro vai. Versão 1.3.

## Testar no computador antes de publicar

O login não funciona abrindo o `index.html` com dois cliques. Na pasta do projeto, rode `npx serve` e abra o endereço `http://localhost` que aparecer. A conexão com o banco só funciona publicada na Vercel.

Se você já importou dados na versão anterior: lá, use Ajustes, Baixar cópia. Aqui, depois de entrar, Ajustes, Restaurar cópia.

## Passo 1. Liberar os bancos no Meu Pluggy

1. Entre em https://meu.pluggy.ai e conecte o Nubank e o Santander. Você autoriza no app de cada banco.
2. Marque conta **e** cartão de crédito quando o banco perguntar o que compartilhar.
3. Abra "Acesso à API", ative e selecione as duas conexões.
4. Guarde o Client ID, o Client Secret e o Item ID de cada banco.

O Client Secret é uma senha. Não mande por chat nem coloque em nenhum arquivo do projeto.

## Passo 2. Firebase

O projeto `finora-4099b` já está ligado em `js/config.js`. No console do Firebase, falta:

1. Authentication, Método de login: ative **Google** e **E-mail/senha**.
2. Firestore Database: crie em modo de produção.
3. Na aba Regras do Firestore, cole o conteúdo de `firestore.rules` e publique.

Quem cria conta com e-mail e senha precisa confirmar o e-mail antes de entrar.

## Passo 3. Vercel

1. Publique a pasta inteira como projeto novo (Framework: Other, sem comando de build). A pasta `api` precisa ir junto.
2. Em Settings, Environment Variables, crie:

| Nome | Valor |
|---|---|
| `PLUGGY_CLIENT_ID` | Client ID do Meu Pluggy |
| `PLUGGY_CLIENT_SECRET` | Client Secret do Meu Pluggy |
| `FIREBASE_PROJECT_ID` | `finora-4099b` |
| `EMAIL_PERMITIDO` | o e-mail com que você vai entrar |

3. Faça um novo deploy. Variável criada depois do deploy só vale no próximo.
4. No Firebase, Authentication, Configurações, Domínios autorizados: adicione o endereço `.vercel.app` do projeto.

## Passo 4. Conectar

1. Abra o endereço da Vercel e entre ou crie sua conta.
2. Ajustes, Conectar banco: cole o Item ID do Nubank. Repita com o do Santander.
3. Em Ajustes, preencha seu nome completo e confira o dia de fechamento e vencimento dos cartões.
4. Em Compromissos, confirme o que se repete todo mês.
5. No celular, abra o mesmo endereço e use "Adicionar à tela inicial".

O app busca lançamentos ao abrir, se a última busca tiver mais de 6 horas. O Meu Pluggy renova os dados uma vez por dia.

## Bancos de outra pessoa da casa

O Meu Pluggy só libera contas do CPF verificado. Por isso cada pessoa cria o próprio Meu Pluggy e autoriza os próprios bancos.

1. Na Vercel, crie `PLUGGY_CLIENT_ID_2` e `PLUGGY_CLIENT_SECRET_2` com as chaves dela e faça um redeploy. Para uma terceira e quarta pessoa, use `_3` e `_4`.
2. No Finora, conecte o banco com o Item ID dela. O app descobre sozinho de quem é.
3. Em Ajustes, coloque os dois nomes completos, separados por vírgula.

Quem entra no seu Finora vê os lançamentos de todos os bancos conectados nele.

## Como ele calcula

- Compra à vista no cartão conta no mês da compra. Parcela conta no mês em que é cobrada. Dá para mudar em Ajustes.
- Pagamento de fatura não é gasto, porque as compras já foram contadas. Se não houver compras do cartão, ele conta e avisa.
- Transferência entre suas contas e dinheiro guardado não são gasto.
- "Ainda dá para gastar" = renda − o que saiu − o que foi guardado − o que ainda vai vencer no mês.

## Se algo der errado

| Mensagem | O que fazer |
|---|---|
| Autorize este endereço no Firebase | Passo 3, item 4 |
| O Firestore recusou o acesso | Passo 2, item 3 |
| Faltam ... nas variáveis da Vercel | Passo 3, itens 2 e 3 |
| Este e-mail não tem acesso | `EMAIL_PERMITIDO` diferente do e-mail do login |
| A autorização venceu | Renove em meu.pluggy.ai. Se o Item ID mudar, desconecte e conecte de novo, ligando às contas que já existem |

## Arquivos

- `js/nucleo.js`: regras e cálculos
- `js/app.js`: telas
- `js/dados.js`: gravação e dados de exemplo
- `api/pluggy.js`: conversa com a Pluggy no servidor
- `testes/`: rode com `npm test`
