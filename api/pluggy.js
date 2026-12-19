// Ponte com a Pluggy. Roda no servidor da Vercel: as chaves nunca vão para o navegador.
// Só lê dados (status, contas e lançamentos). Não existe aqui nenhuma função que movimente dinheiro.
const crypto = require('node:crypto');

const PLUGGY = 'https://api.pluggy.ai';
const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let certs = null, certsAte = 0;
const guardadas = {}; // chave temporária de cada titular

class Erro extends Error { constructor(status, msg, semAcesso) { super(msg); this.status = status; this.semAcesso = !!semAcesso; } }

async function conferirLogin(req) {
  const projeto = process.env.FIREBASE_PROJECT_ID;
  const emails = (process.env.EMAIL_PERMITIDO || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!projeto || !emails.length) throw new Erro(500, 'Faltam FIREBASE_PROJECT_ID ou EMAIL_PERMITIDO nas variáveis da Vercel.');
  const negar = () => new Erro(401, 'Login inválido ou vencido. Saia e entre de novo.');
  const partes = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.');
  if (partes.length !== 3) throw negar();
  let cab, d;
  try { [cab, d] = partes.slice(0, 2).map(p => JSON.parse(Buffer.from(p, 'base64url').toString())); } catch (e) { throw negar(); }
  if (!cab || !d || cab.alg !== 'RS256') throw negar();
  if (!certs || Date.now() > certsAte) {
    const r = await fetch(CERTS);
    if (!r.ok) throw new Erro(502, 'Não consegui validar o login com o Google. Tente de novo.');
    certs = await r.json(); certsAte = Date.now() + 36e5;
  }
  if (!Object.hasOwn(certs, String(cab.kid))) throw negar();
  const ok = crypto.verify('RSA-SHA256', Buffer.from(partes[0] + '.' + partes[1]), certs[cab.kid], Buffer.from(partes[2], 'base64url'));
  const agora = Date.now() / 1000;
  if (!ok || d.aud !== projeto || d.iss !== 'https://securetoken.google.com/' + projeto || !d.sub || !(d.exp > agora) || !(d.iat <= agora + 60)) throw negar();
  if (!d.email_verified) throw new Erro(403, 'Confirme seu e-mail antes de conectar um banco.');
  if (!emails.includes(String(d.email).toLowerCase())) throw new Erro(403, 'Este e-mail não tem acesso à conexão bancária.');
}

// Cada pessoa tem as próprias chaves no Meu Pluggy: titular 1 usa PLUGGY_CLIENT_ID, o 2 usa PLUGGY_CLIENT_ID_2, e assim por diante.
const TITULARES = [1, 2, 3, 4];
const nomeVar = (base, n) => base + (n > 1 ? '_' + n : '');
const lerVar = (base, n) => (process.env[nomeVar(base, n)] || '').trim();
const configurados = () => TITULARES.filter(n => n === 1 || lerVar('PLUGGY_CLIENT_ID', n) || lerVar('PLUGGY_CLIENT_SECRET', n));

async function apiKey(n, nova) {
  if (!nova && guardadas[n] && Date.now() < guardadas[n].ate) return guardadas[n].chave;
  const vId = nomeVar('PLUGGY_CLIENT_ID', n), vSec = nomeVar('PLUGGY_CLIENT_SECRET', n);
  const clientId = lerVar('PLUGGY_CLIENT_ID', n), clientSecret = lerVar('PLUGGY_CLIENT_SECRET', n);
  if (!clientId || !clientSecret) throw new Erro(500, `Faltam ${vId} ou ${vSec} nas variáveis da Vercel.`);
  const entrar = () => fetch(PLUGGY + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, clientSecret }) });
  let r = await entrar();
  if (r.status === 429 || r.status >= 500) { await new Promise(ok => setTimeout(ok, 1200)); r = await entrar(); } // falha passageira: tenta mais uma vez
  if (!r.ok) {
    const motivo = (await r.json().catch(() => ({}))).codeDescription || '';
    console.error('Pluggy /auth recusou:', vId, r.status, motivo); // nunca registra as chaves
    if (motivo === 'CLIENT_SECRET_EXPIRED') throw new Erro(502, `O Client Secret venceu. Gere outro no Meu Pluggy, troque ${vSec} na Vercel e faça um redeploy.`);
    if (motivo === 'CLIENT_DISABLED') throw new Erro(502, 'Seu acesso à API está desativado. Ative em Acesso à API, no Meu Pluggy.');
    if (motivo === 'CLIENT_IP_NOT_ALLOWED') throw new Erro(502, 'O Meu Pluggy está limitando o acesso por endereço IP. Retire esse limite nas configurações da API.');
    if (r.status === 400 || r.status === 401 || r.status === 403) throw new Erro(502, `As chaves da Vercel não valem mais ou estão erradas. Confira ${vId} e ${vSec} e faça um redeploy.`);
    throw new Erro(502, `A Pluggy está fora do ar ou ocupada (erro ${r.status}). Suas chaves não são o problema. Tente de novo em alguns minutos.`);
  }
  guardadas[n] = { chave: (await r.json()).apiKey, ate: Date.now() + 100 * 6e4 }; // vale 2 horas
  return guardadas[n].chave;
}
async function pluggy(n, caminho, repetiu) {
  const r = await fetch(PLUGGY + caminho, { headers: { 'X-API-KEY': await apiKey(n, repetiu) } });
  if ((r.status === 401 || r.status === 403) && !repetiu) return pluggy(n, caminho, true);
  if (r.ok) return r.json();
  const c = await r.json().catch(() => ({}));
  if (r.status === 404 || r.status === 403) throw new Erro(404, 'A Pluggy não encontrou essa conexão. Confira o Item ID.', true);
  if (r.status === 429) throw new Erro(429, 'Muitas consultas seguidas. Espere um minuto e tente de novo.');
  throw new Erro(502, `A Pluggy respondeu com erro ${r.status}${c.message ? ': ' + String(c.message).slice(0, 160) : '.'}`);
}

// A Pluggy manda data pura como meia-noite UTC; com hora, converte para o horário de São Paulo.
function dia(s) {
  if (!s) return null;
  s = String(s);
  if (s.length === 10 || /T00:00:00(\.0+)?Z$/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return isNaN(d) ? null : d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
const diaDoMes = (s) => { const d = dia(s); return d ? +d.slice(8) : null; };

function conta(a) {
  const cartao = a.type === 'CREDIT', cd = a.creditData || {};
  return {
    id: a.id, tipo: cartao ? 'cartao' : 'banco', nome: a.marketingName || a.name || (cartao ? 'Cartão' : 'Conta'),
    final: String(a.number || '').replace(/\W/g, '').slice(-4), saldo: typeof a.balance === 'number' ? a.balance : null,
    ...(cartao ? { fecha: diaDoMes(cd.balanceCloseDate), vence: diaDoMes(cd.balanceDueDate), limite: cd.creditLimit ?? null, disponivel: cd.availableCreditLimit ?? null } : {})
  };
}
function lancamento(t, cartao) {
  const bruto = typeof t.amountInAccountCurrency === 'number' ? t.amountInAccountCurrency : t.amount;
  // No cartão, positivo é compra. Na conta, quem manda é o tipo (DEBIT sai, CREDIT entra).
  const valor = cartao ? -bruto : (t.type === 'DEBIT' ? -Math.abs(bruto) : Math.abs(bruto));
  const m = t.creditCardMetadata || {}, pd = t.paymentData || {};
  let desc = String(t.description || t.descriptionRaw || 'Sem descrição').trim();
  const outro = ((valor < 0 ? pd.receiver : pd.payer) || {}).name || (t.merchant || {}).name || '';
  if (outro && !desc.toLowerCase().includes(String(outro).toLowerCase())) desc += ' - ' + outro;
  const r = { id: t.id, data: dia(t.date), valor, desc: desc.slice(0, 160) };
  if (t.status === 'PENDING') r.pendente = true;
  if (t.category) r.catBanco = t.category;
  if (cartao && m.totalInstallments > 1 && m.installmentNumber >= 1) r.parcela = { n: m.installmentNumber, total: m.totalInstallments };
  if (cartao && /^\d{4}-\d{2}/.test(m.billForecastDate || '')) r.mesFatura = m.billForecastDate.slice(0, 7);
  return r;
}

// Descobre de quem é a conexão testando as chaves de cada titular
async function acharItem(itemId, titular) {
  const todos = configurados(), ordem = todos.includes(titular) ? [titular, ...todos.filter(n => n !== titular)] : todos;
  let outro = null;
  for (const n of ordem) {
    try { return { n, item: await pluggy(n, '/items/' + itemId) }; } catch (e) { if (!(e instanceof Erro)) throw e; if (!e.semAcesso && !outro) outro = e; }
  }
  throw outro || new Erro(404, todos.length > 1
    ? 'Nenhuma das contas do Meu Pluggy tem essa conexão. Confira o Item ID e se o banco está liberado em Acesso à API.'
    : 'Essa conexão não está na sua conta do Meu Pluggy. Confira o Item ID. Se o banco é de outra pessoa, coloque as chaves dela na Vercel em PLUGGY_CLIENT_ID_2 e PLUGGY_CLIENT_SECRET_2.');
}

async function tratar(corpo) {
  if (corpo.acao === 'conexao') {
    if (!UUID.test(corpo.itemId || '')) throw new Erro(400, 'O Item ID deve ter este formato: 8 letras ou números, traço, 4, traço, 4, traço, 4, traço, 12.');
    const { n, item: it } = await acharItem(corpo.itemId, corpo.titular);
    const ac = await pluggy(n, '/accounts?itemId=' + corpo.itemId);
    return {
      titular: n,
      status: it.status, erro: it.error ? it.error.code || 'ERRO' : null, atualizadoEm: it.lastUpdatedAt || it.updatedAt || null,
      venceEm: it.consentExpiresAt || null, banco: (it.connector || {}).name || 'Banco', contas: (ac.results || []).map(conta)
    };
  }
  if (corpo.acao === 'lancamentos') {
    if (!UUID.test(corpo.contaId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(corpo.desde || '')) throw new Erro(400, 'Pedido incompleto.');
    const titular = configurados().includes(corpo.titular) ? corpo.titular : 1;
    const lista = []; let depois = null;
    for (let i = 0; i < 20; i++) {
      const q = new URLSearchParams({ accountId: corpo.contaId, dateFrom: corpo.desde });
      if (depois) q.set('after', depois);
      const r = await pluggy(titular, '/v2/transactions?' + q);
      for (const t of r.results || []) { const l = lancamento(t, corpo.cartao === true); if (l.data && l.valor) lista.push(l); }
      if (!r.next) return { lancamentos: lista };
      depois = new URLSearchParams(String(r.next).split('?').pop()).get('after');
      if (!depois) throw new Erro(502, 'A Pluggy mudou o formato da paginação. Nada foi alterado.');
    }
    throw new Erro(502, 'Lançamentos demais neste período. Nada foi alterado.');
  }
  throw new Erro(400, 'Ação desconhecida.');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  try {
    await conferirLogin(req);
    const corpo = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    res.status(200).json(await tratar(corpo));
  } catch (e) {
    if (!(e instanceof Erro)) console.error('Falha inesperada:', e.message);
    res.status(e.status || 500).json({ erro: e instanceof Erro ? e.message : 'Falha inesperada no servidor.' });
  }
};
module.exports._teste = { lancamento, conta, dia };
