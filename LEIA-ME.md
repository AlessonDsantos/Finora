# Finora

App de finanças para descobrir para onde o dinheiro vai. Versão 1.7.

## Testar no computador antes de publicar

O login não funciona abrindo o `index.html` com dois cliques. Na pasta do projeto, rode `npx serve` e abra o endereço `http://localhost` que aparecer. A conexão com o banco só funciona publicada na Vercel.

Se você já importou dados na versão anterior: lá, use Ajustes, Baixar cópia. Aqui, depois de entrar, Ajustes, Restaurar cópia.

## Passo 1. Firebase

O projeto `finora-4099b` já está ligado em `js/config.js`. No console do Firebase, falta:

1. Authentication, Método de login: ative **Google** e **E-mail/senha**.
2. Firestore Database: crie em modo de produção.
3. Na aba Regras do Firestore, cole o conteúdo de `firestore.rules` e publique.

Quem cria conta com e-mail e senha precisa confirmar o e-mail antes de entrar.

## Passo 2. Vercel

1. Publique a pasta inteira como projeto novo (Framework: Other, sem comando de build). A pasta `api` precisa ir junto.
2. Em Settings, Environment Variables, crie (uma vez só, não muda quando entra gente nova):

| Nome | Valor |
|---|---|
| `FIREBASE_PROJECT_ID` | `finora-4099b` |
| `CHAVE_MESTRA` | 32 ou mais caracteres aleatórios. Criptografa as chaves de todos. Se trocar, cada pessoa precisa colar as próprias chaves de novo |

   Para os avisos no celular, mais duas (opcionais, também uma vez só):

| Nome | Valor |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Conteúdo inteiro do arquivo JSON baixado em Firebase, Configurações do projeto, Contas de serviço, Gerar nova chave privada. Dá acesso total ao banco de dados: nunca coloque no repositório |
| `CRON_SECRET` | 32 ou mais letras e números aleatórios. Só a Vercel usa, para chamar a verificação diária |

3. Faça um novo deploy. Variável criada depois do deploy só vale no próximo.
4. No Firebase, Authentication, Configurações, Domínios autorizados: adicione o endereço `.vercel.app` do projeto.

## Como cada pessoa conecta os próprios bancos

Ninguém precisa mexer na Vercel.

1. Cria a conta no Finora e confirma o e-mail.
2. Em https://meu.pluggy.ai, cria a conta com o próprio CPF, conecta os bancos (conta e cartão) e ativa "Acesso à API".
3. No Finora, em Ajustes, Conectar banco, cola o Client ID e o Client Secret. Só na primeira vez.
4. Cola o Item ID de cada banco.

Para somar a casa toda num Finora só: Ajustes, Pessoas, Adicionar pessoa. O app descobre sozinho de quem é cada banco.

O app busca lançamentos ao abrir, se a última busca tiver mais de 6 horas. O Meu Pluggy renova os dados uma vez por dia.

Quem administra o Firebase consegue ver os lançamentos de todos os usuários pelo console. Avise quem for usar.

## Como ele calcula

- Compra à vista no cartão conta no mês da compra. Parcela conta no mês em que é cobrada. Dá para mudar em Ajustes.
- Pagamento de fatura não é gasto, porque as compras já foram contadas. Se não houver compras do cartão, ele conta e avisa.
- O seletor no topo mostra a casa toda ou uma pessoa. O gasto fica com o dono da conta que pagou.
- Pix entre pessoas da casa é neutro em Todos. Na visão de cada um, aparece em linha própria e muda o que sobra.
- Transferência entre suas contas e dinheiro guardado não são gasto.
- "Ainda dá para gastar" = renda − o que saiu − o que foi guardado − o que ainda vai vencer no mês.

## Contas a pagar e "já pagou?"

- Em Compromissos, a pessoa cadastra contas avulsas ou mensais, parcelas e assinaturas. Com "Perguntar no dia se já paguei" ligado, o app pergunta ao abrir e por notificação (verificação diária, perto das 9h).
- "Já paguei" cria o gasto; "Ainda não" pede uma nova data e volta a perguntar nela. Sem resposta, a notificação se repete no máximo por mais dois dias; a pergunta continua no app.
- As respostas ficam em `baixas`, dentro de `dados/geral`. Apagar o gasto criado faz a conta voltar a ser cobrada.
- Com banco conectado, contas mensais vêm com a pergunta desligada, porque o pagamento aparece sozinho.

## "Posso comprar?" e resumo da semana

- "Posso comprar?" usa a renda, as contas, parcelas e assinaturas já conhecidas e a média do dia a dia de até 3 meses completos. Mostra a sobra mês a mês, o melhor mês nos próximos 12 e quando daria para pagar à vista.
- O resumo sai aos domingos por notificação, sem valores; os números aparecem ao abrir. Dá para desligar em Ajustes.
- O que entra em cada categoria está em `ENTRA`, em `js/nucleo.js`. Aparece em um balão ao passar o mouse e, no celular, ao tocar na categoria.
- "Falta pagar" usa os últimos 3 meses (`acharContas`): assinatura entra na primeira cobrança; conta fixa, com 2 meses; outros gastos, com 3 meses de dia e valor parecidos. Saem quando o pagamento aparece, e do cadastro depois de 70 dias sem cobrança. "Não se repete" impede que voltem. Só entram sozinhas as de empresas conhecidas (`conhecida`); as outras, com 2 meses de valor parecido, aparecem em Compromissos perguntando se a pessoa reconhece.
- Pix para alguém da casa é reconhecido pelo nome inteiro, cortado no fim ou com o meio abreviado.

## Importar em PDF

- `js/pdf.js` lê o PDF no próprio aparelho, com a biblioteca PDF.js (`vendor/pdf.min.mjs`, licença Apache 2.0), carregada só na primeira vez que alguém importa um PDF. O arquivo e a senha dele não são enviados nem guardados.
- Conhece conta e fatura do Nubank e do Santander, e conta da Caixa, e confere a soma com o total do PDF. Outros bancos passam por uma leitura geral, sem conferência.
- PDF escaneado (imagem) não é aceito. Se um banco mudar o desenho do PDF, a tela avisa quando a soma não bate.

## Onde dá para economizar

- Compara o mês atual com o anterior até o mesmo dia e estima o resto pelo fim do mês passado.
- Sugere corte só em delivery, restaurantes, lazer, compras, transporte, mercado, juros e tarifas. A parte sugerida de cada um está em `CORTES`, em `js/nucleo.js`.
- Cartão, assinaturas e Pix para pessoas recebem dicas, sem valor somado na economia.
- O cálculo é por regras, no aparelho. Nenhum dado vai para serviço de inteligência artificial.

## Teto, limites, reserva e avisos

- Teto geral soma todos os gastos do mês. Limites são por categoria, quantas você quiser. Valem para a casa toda.
- O app avisa em 80% e em 100%, uma vez cada por mês: em uma janela ao abrir e, se ligado, por notificação. O convite para ligar aparece ao salvar um teto ou limite (e uma vez ao abrir, para quem já tem limite); “Agora não” adia por 30 dias.
- A verificação das notificações roda uma vez por dia, perto das 9h. No iPhone, só funciona com o Finora instalado.
- Reserva: usa o saldo guardado que o banco informa. Se o banco não informar, parte do valor que você digitar e acompanha os lançamentos em "Dinheiro guardado".

## Se algo der errado

| Mensagem | O que fazer |
|---|---|
| Autorize este endereço no Firebase | Passo 2, item 4 |
| O Firestore recusou o acesso | Passo 1, item 3 |
| Falta ... nas variáveis da Vercel | Passo 2, itens 2 e 3 |
| O Meu Pluggy não aceitou estas chaves | Ajustes, Pessoas, Trocar chaves |
| A autorização venceu | Renove em meu.pluggy.ai. Se o Item ID mudar, desconecte e conecte de novo, ligando às contas que já existem |

## Arquivos

- `js/nucleo.js`: regras e cálculos
- `js/app.js`: telas
- `js/dados.js`: gravação e dados de exemplo
- `api/pluggy.js`: conversa com a Pluggy no servidor
- `testes/`: rode com `npm test`
