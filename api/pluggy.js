// Ponte com a Pluggy. Roda no servidor da Vercel.
// Cada pessoa cola as próprias chaves no Finora. Aqui elas são conferidas e criptografadas (o "selo").
// O navegador e o Firestore guardam só o selo, que não serve para nada sem a CHAVE_MESTRA e sem o login do dono.
// Só lê dados (status, contas e lançamentos). Não existe aqui nenhuma função que movimente dinheiro.
const crypto = require('node:crypto');

const PLUGGY = 'https://api.pluggy.ai';
const CERTS = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let certs = null, certsAte = 0;
const guardadas = new Map(); // acesso temporário da Pluggy, por par de chaves

class Erro extends Error { constructor(status, msg, semAcesso) { super(msg); this.status = status; this.semAcesso = !!semAcesso; } }

async function conferirLogin(req) {
  const projeto = process.env.FIREBASE_PROJECT_ID;
  if (!projeto) throw new Erro(500, 'Falta FIREBASE_PROJECT_ID nas variáveis da Vercel.');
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
  return { uid: String(d.sub), email: String(d.email).toLowerCase() };
}

// ---------- Selo: as chaves da pessoa, criptografadas e presas ao login dela ----------
function mestra() {
  const m = (process.env.CHAVE_MESTRA || '').trim();
  if (m.length < 32) throw new Erro(500, 'Falta CHAVE_MESTRA nas variáveis da Vercel, com pelo menos 32 caracteres.');
  return crypto.createHash('sha256').update('finora-selo:' + m).digest();
}
function selar(uid, par) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', mestra(), iv);
  c.setAAD(Buffer.from(uid));
  const txt = Buffer.concat([c.update(JSON.stringify(par), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), txt.toString('base64url')].join('.');
}
function abrirSelo(uid, selo) {
  const chave = mestra();
  try {
    const p = String(selo).split('.'); if (p.length !== 4 || p[0] !== 'v1') throw new Error('formato');
    const [iv, tag, txt] = p.slice(1).map(x => Buffer.from(x, 'base64url')); if (iv.length !== 12 || tag.length !== 16) throw new Error('formato');
    const d = crypto.createDecipheriv('aes-256-gcm', chave, iv, { authTagLength: 16 }); d.setAAD(Buffer.from(uid)); d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(txt), d.final()]).toString('utf8'));
  } catch (e) { throw new Erro(400, 'Não consegui abrir as chaves guardadas. Em Ajustes, Pessoas, toque em Trocar chaves e cole de novo.'); }
}
// Só para a mudança: as chaves que antes ficavam na Vercel, liberadas para o e-mail do dono.
function antigas(quem) {
  const emails = (process.env.EMAIL_PERMITIDO || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
  const clientId = (process.env.PLUGGY_CLIENT_ID || '').trim(), clientSecret = (process.env.PLUGGY_CLIENT_SECRET || '').trim();
  return emails.includes(quem.email) && clientId && clientSecret ? { clientId, clientSecret } : null;
}

async function apiKey(par, nova) {
  const { clientId, clientSecret } = par, marca = crypto.createHash('sha256').update(clientId + ':' + clientSecret).digest('hex'), g = guardadas.get(marca);
  if (!nova && g && Date.now() < g.ate) return g.chave;
  const entrar = () => fetch(PLUGGY + '/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, clientSecret }) });
  let r = await entrar();
  if (r.status === 429 || r.status >= 500) { await new Promise(ok => setTimeout(ok, 1200)); r = await entrar(); } // falha passageira: tenta mais uma vez
  if (!r.ok) {
    const motivo = (await r.json().catch(() => ({}))).codeDescription || '';
    console.error('Pluggy /auth recusou:', r.status, motivo); // nunca registra as chaves
    if (motivo === 'CLIENT_SECRET_EXPIRED') throw new Erro(502, 'O Client Secret venceu. Gere outro no Meu Pluggy e cole em Ajustes, Pessoas, Trocar chaves.');
    if (motivo === 'CLIENT_DISABLED') throw new Erro(502, 'Seu acesso à API está desativado. Ative em Acesso à API, no Meu Pluggy.');
    if (motivo === 'CLIENT_IP_NOT_ALLOWED') throw new Erro(502, 'O Meu Pluggy está limitando o acesso por endereço IP. Retire esse limite nas configurações da API.');
    if (r.status === 400 || r.status === 401 || r.status === 403) throw new Erro(502, 'O Meu Pluggy não aceitou estas chaves. Confira o Client ID e o Client Secret. Se foi gerado um secret novo, use o último: em Ajustes, Pessoas, Trocar chaves.');
    throw new Erro(502, `A Pluggy está fora do ar ou ocupada (erro ${r.status}). Suas chaves não são o problema. Tente de novo em alguns minutos.`);
  }
  const chave = (await r.json()).apiKey;
  if (guardadas.size > 200) guardadas.clear();
  guardadas.set(marca, { chave, ate: Date.now() + 100 * 6e4 }); // vale 2 horas
  return chave;
}
async function pluggy(par, caminho, repetiu) {
  const r = await fetch(PLUGGY + caminho, { headers: { 'X-API-KEY': await apiKey(par, repetiu) } });
  if ((r.status === 401 || r.status === 403) && !repetiu) return pluggy(par, caminho, true);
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

// Descobre de quem é a conexão testando as chaves de cada pessoa cadastrada
async function acharItem(itemId, pares) {
  let outro = null;
  for (let i = 0; i < pares.length; i++) {
    try { return { i, item: await pluggy(pares[i], '/items/' + itemId) }; } catch (e) { if (!(e instanceof Erro)) throw e; if (!e.semAcesso && !outro) outro = e; }
  }
  throw outro || new Erro(404, pares.length > 1
    ? 'Nenhuma das pessoas cadastradas tem essa conexão. Confira o Item ID e se o banco está liberado em Acesso à API.'
    : 'Essa conexão não está no Meu Pluggy cadastrado aqui. Confira o Item ID. Se o banco é de outra pessoa, adicione as chaves dela antes.');
}

// Saldo guardado (caixinha, CDB, poupança). Nem todo banco informa: nesse caso devolve null e nada se perde.
async function investimentos(par, itemId) {
  try {
    const r = await pluggy(par, '/v2/investments?itemId=' + itemId);
    return (r.results || []).filter(i => i.status !== 'TOTAL_WITHDRAWAL' && typeof i.balance === 'number' && i.balance > 0 && (i.currencyCode || 'BRL') === 'BRL')
      .slice(0, 100).map(i => ({ id: i.id, nome: String(i.name || i.subtype || 'Investimento').slice(0, 80), saldo: i.balance }));
  } catch (e) { return null; }
}
async function lerConexao(par, itemId, it) {
  const [ac, invest] = await Promise.all([pluggy(par, '/accounts?itemId=' + itemId), investimentos(par, itemId)]);
  return {
    status: it.status, erro: it.error ? it.error.code || 'ERRO' : null, atualizadoEm: it.lastUpdatedAt || it.updatedAt || null,
    venceEm: it.consentExpiresAt || null, banco: (it.connector || {}).name || 'Banco', contas: (ac.results || []).map(conta), invest
  };
}
async function lerLancamentos(par, contaId, desde, cartao) {
  const lista = []; let depois = null;
  for (let i = 0; i < 20; i++) {
    const q = new URLSearchParams({ accountId: contaId, dateFrom: desde });
    if (depois) q.set('after', depois);
    const r = await pluggy(par, '/v2/transactions?' + q);
    for (const t of r.results || []) { const l = lancamento(t, cartao); if (l.data && l.valor) lista.push(l); }
    if (!r.next) return lista;
    depois = new URLSearchParams(String(r.next).split('?').pop()).get('after');
    if (!depois) throw new Erro(502, 'A Pluggy mudou o formato da paginação. Nada foi alterado.');
  }
  throw new Erro(502, 'Lançamentos demais neste período. Nada foi alterado.');
}

async function tratar(corpo, quem) {
  if (corpo.acao === 'chaves') {
    const clientId = String(corpo.clientId || '').trim(), clientSecret = String(corpo.clientSecret || '').trim();
    if (!UUID.test(clientId)) throw new Erro(400, 'O Client ID deve ter este formato: 8 letras ou números, traço, 4, traço, 4, traço, 4, traço, 12.');
    if (clientSecret.length < 16 || clientSecret.length > 300) throw new Erro(400, 'O Client Secret parece incompleto. Copie de novo no Meu Pluggy.');
    mestra(); await apiKey({ clientId, clientSecret }, true); // só guarda se a Pluggy aceitar
    return { selo: selar(quem.uid, { clientId, clientSecret }), final: clientId.slice(-4) };
  }
  if (corpo.acao === 'migrar') {
    const par = antigas(quem); if (!par) return { selo: null };
    return { selo: selar(quem.uid, par), final: par.clientId.slice(-4) };
  }
  if (corpo.acao === 'conexao') {
    if (!UUID.test(corpo.itemId || '')) throw new Erro(400, 'O Item ID deve ter este formato: 8 letras ou números, traço, 4, traço, 4, traço, 4, traço, 12.');
    const selos = Array.isArray(corpo.selos) ? corpo.selos.slice(0, 10) : [], velho = selos.length ? null : antigas(quem);
    const pares = velho ? [velho] : selos.map(x => abrirSelo(quem.uid, x));
    if (!pares.length) throw new Erro(400, 'Cadastre primeiro as chaves do Meu Pluggy.');
    if (pares.some(p => p.clientId.toLowerCase() === corpo.itemId.toLowerCase())) throw new Erro(400, 'Este é o Client ID, não o Item ID. No Meu Pluggy, cada banco tem o próprio Item ID.');
    const { i, item: it } = await acharItem(corpo.itemId, pares), par = pares[i];
    return { titular: i, ...(await lerConexao(par, corpo.itemId, it)) };
  }
  if (corpo.acao === 'lancamentos') {
    if (!UUID.test(corpo.contaId || '') || !/^\d{4}-\d{2}-\d{2}$/.test(corpo.desde || '')) throw new Erro(400, 'Pedido incompleto.');
    const par = corpo.selo ? abrirSelo(quem.uid, corpo.selo) : antigas(quem);
    if (!par) throw new Erro(400, 'Cadastre primeiro as chaves do Meu Pluggy.');
    return { lancamentos: await lerLancamentos(par, corpo.contaId, corpo.desde, corpo.cartao === true) };
  }
  throw new Erro(400, 'Ação desconhecida.');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'Use POST.' });
  try {
    const quem = await conferirLogin(req);
    const corpo = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    res.status(200).json(await tratar(corpo, quem));
  } catch (e) {
    if (!(e instanceof Erro)) console.error('Falha inesperada:', e.message);
    res.status(e.status || 500).json({ erro: e instanceof Erro ? e.message : 'Falha inesperada no servidor.' });
  }
};
module.exports._teste = { lancamento, conta, dia };
module.exports.interno = { Erro, conferirLogin, mestra, abrirSelo, pluggy, lerConexao, lerLancamentos };
