// Avisos no celular. Uma vez por dia a Vercel chama este endereço: ele busca os lançamentos novos,
// compara com os limites e manda a notificação. Só lê os dados da pessoa; guarda apenas o que já avisou.
const crypto = require('node:crypto');
let webpush = null; // carregada só quando precisa enviar
const biblioteca = async () => webpush || (webpush = ((m) => m.default || m)(await import('web-push')));
const N = require('../js/nucleo.js');
const { Erro, conferirLogin, mestra, abrirSelo, pluggy, lerConexao, lerLancamentos } = require('./pluggy.js').interno;

// Só os serviços oficiais de notificação dos navegadores, para ninguém usar o servidor para chamar outros endereços
const SERVICOS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
const subValida = (s) => !!(s && typeof s.endpoint === 'string' && s.endpoint.length < 1000 && SERVICOS.test(s.endpoint) && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string');

function vapid() { // o par de chaves de notificação nasce da CHAVE_MESTRA: não precisa de mais uma variável
  const privada = crypto.createHash('sha256').update('finora-avisos:').update(mestra()).digest();
  const c = crypto.createECDH('prime256v1'); c.setPrivateKey(privada);
  return { publicKey: c.getPublicKey().toString('base64url'), privateKey: privada.toString('base64url') };
}
const enviar = async (sub, msg) => { const v = vapid(); return (await biblioteca()).sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, JSON.stringify(msg), { TTL: 43200, timeout: 10000, vapidDetails: { subject: 'https://finora-five-iota.vercel.app', ...v } }); };

// ---------- Firestore, com a conta de serviço ----------
let acesso = null;
async function google() {
  if (acesso && Date.now() < acesso.ate) return acesso;
  let c; try { c = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || ''); } catch (e) { c = null; }
  if (!c || !c.client_email || !c.private_key || !c.project_id) throw new Erro(500, 'Falta FIREBASE_SERVICE_ACCOUNT nas variáveis da Vercel.');
  const agora = Math.floor(Date.now() / 1000), b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const t = b({ alg: 'RS256', typ: 'JWT' }) + '.' + b({ iss: c.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600 });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: t + '.' + crypto.sign('RSA-SHA256', Buffer.from(t), c.private_key).toString('base64url') }).toString() });
  if (!r.ok) throw new Erro(502, 'O Google recusou a conta de serviço.');
  acesso = { token: (await r.json()).access_token, ate: Date.now() + 50 * 6e4, base: `https://firestore.googleapis.com/v1/projects/${c.project_id}/databases/(default)/documents` };
  return acesso;
}
async function fs(caminho, op) {
  const g = await google(), r = await fetch(g.base + caminho, { ...op, headers: { Authorization: 'Bearer ' + g.token, 'Content-Type': 'application/json' } });
  if (r.status === 404 && !op) return null;
  if (!r.ok) throw new Erro(502, 'O Firestore respondeu com erro ' + r.status + '.');
  return r.json();
}
const texto = (v) => (v && v.stringValue) || '';
const mapa = (v) => Object.entries((v && v.mapValue && v.mapValue.fields) || {}).map(([k, x]) => [k, texto(x)]);

async function assinantes() {
  const r = await fs(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'usuarios' }], where: { fieldFilter: { field: { fieldPath: 'temPush' }, op: 'EQUAL', value: { booleanValue: true } } }, limit: 300 } }) });
  return r.filter(x => x.document).map(x => {
    const subs = []; for (const [id, s] of mapa(x.document.fields.push)) { try { const j = JSON.parse(s); if (subValida(j)) subs.push({ id, sub: j }); } catch (e) { /* ignora */ } }
    return { uid: x.document.name.split('/').pop(), subs };
  }).filter(p => p.subs.length);
}
async function carregar(uid) {
  const base = '/usuarios/' + encodeURIComponent(uid), [g, a] = await Promise.all([fs(base + '/dados/geral'), fs(base + '/dados/avisos')]);
  if (!g) return null;
  const S = { config: {}, contas: [], regras: [], recorrentes: [], parcelamentos: [], titulares: [], conexoes: [], limites: {}, ...JSON.parse(texto(g.fields.json) || '{}'), tx: [] };
  let pagina = '';
  do {
    const r = await fs(base + '/meses?pageSize=50' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''));
    for (const d of (r && r.documents) || []) for (const [, t] of mapa(d.fields.tx)) S.tx.push(JSON.parse(t));
    pagina = r && r.nextPageToken;
  } while (pagina);
  return { S, vistos: a ? JSON.parse(texto(a.fields.json) || '{}') : {} };
}
async function atualizar(uid, S) { // em memória: quem grava os lançamentos é o app, quando a pessoa abre
  const d = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  for (const con of S.conexoes) {
    try {
      const t = S.titulares.find(x => x.id === con.titular); if (!t) continue;
      const par = abrirSelo(uid, t.selo), r = await lerConexao(par, con.id, await pluggy(par, '/items/' + encodeURIComponent(con.id)));
      for (const c of r.contas) {
        const k = S.contas.find(x => x.id === con.mapa[c.id]); if (!k) continue;
        N.aplicarPluggy(S, k, await lerLancamentos(par, c.id, d, c.tipo === 'cartao'), d);
      }
    } catch (e) { console.error('Conexão não atualizou:', e.message); }
  }
  N.marcarTransferencias(S);
}
// Sem valores em reais: a mensagem pode aparecer com a tela bloqueada
function mensagem(l) {
  const f = (x) => x.nivel === 100 ? `${x.nome} chegou a ${Math.round(x.uso * 100)}% do limite.` : `${x.nome} já usou ${Math.round(x.uso * 100)}% do limite.`;
  const passou = l.some(x => x.nivel === 100);
  return { titulo: passou ? 'Limite atingido' : 'Limite perto do fim', texto: l.slice(0, 4).map(f).join(' ') + (l.length > 4 ? ` E mais ${l.length - 4}.` : '') };
}
// Uma notificação por conta, para dar para responder nela mesma. Acima de 4, as outras vão em uma só.
function cobrancas(l, hoje) {
  const dia = (d) => d.slice(8) + '/' + d.slice(5, 7), m = l.slice(0, 4).map(x => ({ titulo: `Você já pagou ${x.nome}?`, texto: (x.quando === hoje ? (x.adiada ? 'Você disse que pagaria hoje.' : 'Vence hoje.') : `${x.adiada ? 'Você disse que pagaria em' : 'Era para'} ${dia(x.quando)}.`) + ' Toque para responder.', pagar: x.k }));
  if (l.length > 4) m.push({ titulo: `E mais ${l.length - 4} para conferir`, texto: 'Abra o Finora para dizer se já pagou.' });
  return m;
}
const domingo = (d) => new Date(d + 'T12:00:00Z').getUTCDay() === 0;
function semanal(S, hoje) { // sem valores: os números aparecem ao abrir
  const s = N.resumoSemana(S, hoje); if (!s.gasto && !s.anterior) return null;
  const u = Math.round(s.usoTeto * 100), t = !s.teto ? '' : s.usoTeto >= 1 ? 'Você passou do teto do mês. ' : s.usoTeto > s.parteMes + 0.05 ? `Você já usou ${u}% do teto, mais rápido que o mês. ` : `Você usou ${u}% do teto e está no ritmo. `;
  return { titulo: 'Sua semana no Finora', texto: t + (s.top ? `O que mais pesou: ${s.top.nome}. ` : '') + 'Toque para ver quanto dá para gastar.', semana: true };
}
async function verificar(p, hoje) {
  const mes = hoje.slice(0, 7), d = await carregar(p.uid); if (!d) return 0; const resumir = domingo(hoje) && !d.S.config.semResumo && d.vistos.semana !== hoje; if (!(resumir || N.limitesDoMes(d.S, mes).length || N.perguntas(d.S, hoje).length)) return 0;
  await atualizar(p.uid, d.S);
  const a = N.alertasNovos(d.S, mes, d.vistos), q = N.novasPerguntas(d.S, hoje, d.vistos), msgs = cobrancas(q.novas, hoje); if (a.novos.length) msgs.unshift(mensagem(a.novos)); const sem = resumir && semanal(d.S, hoje); if (sem) msgs.push(sem); if (!msgs.length) return 0;
  a.vistos.contas = q.contas; a.vistos.semana = sem ? hoje : d.vistos.semana;
  let ok = 0;
  for (const { id, sub } of p.subs) {
    try { for (const m of msgs) { await enviar(sub, m); ok++; } } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await fs(`/usuarios/${encodeURIComponent(p.uid)}?updateMask.fieldPaths=${encodeURIComponent('push.`' + id.replace(/[^\w-]/g, '') + '`')}`, { method: 'PATCH', body: JSON.stringify({ fields: {} }) }).catch(() => {}); // aparelho desinstalou
      else console.error('Aviso não saiu:', e.statusCode || e.message);
    }
  }
  if (ok) await fs(`/usuarios/${encodeURIComponent(p.uid)}/dados/avisos`, { method: 'PATCH', body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(a.vistos) } } }) });
  return ok;
}
function autorizado(req) {
  const s = (process.env.CRON_SECRET || '').trim(); if (s.length < 16) return false;
  const h = (x) => crypto.createHash('sha256').update(x).digest();
  return crypto.timingSafeEqual(h(String(req.headers.authorization || '')), h('Bearer ' + s));
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      if (!autorizado(req)) return res.status(401).json({ erro: 'Não autorizado.' });
      const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }), l = await assinantes();
      let enviados = 0, falhas = 0;
      for (let i = 0; i < l.length; i += 5) for (const r of await Promise.allSettled(l.slice(i, i + 5).map(p => verificar(p, hoje)))) { if (r.status === 'fulfilled') enviados += r.value; else { falhas++; console.error('Pessoa não verificada:', r.reason && r.reason.message); } }
      return res.status(200).json({ pessoas: l.length, enviados, falhas });
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não aceito.' });
    await conferirLogin(req);
    const corpo = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    if (corpo.acao === 'chave') return res.status(200).json({ chave: vapid().publicKey, diario: (process.env.CRON_SECRET || '').trim().length >= 16 && !!process.env.FIREBASE_SERVICE_ACCOUNT });
    if (corpo.acao === 'testar') {
      if (!subValida(corpo.sub)) throw new Erro(400, 'Este navegador usa um serviço de avisos que não reconheço.');
      try { await enviar(corpo.sub, { titulo: 'Avisos ligados', texto: 'O Finora avisa aqui quando um limite estiver perto e no dia de pagar uma conta.' }); } catch (e) { throw new Erro(502, 'O serviço de avisos recusou (' + (e.statusCode || 'sem resposta') + '). Desative e ative de novo.'); }
      return res.status(200).json({ ok: true });
    }
    throw new Erro(400, 'Ação desconhecida.');
  } catch (e) {
    if (!(e instanceof Erro)) console.error('Falha inesperada:', e.message);
    res.status(e.status || 500).json({ erro: e instanceof Erro ? e.message : 'Falha inesperada no servidor.' });
  }
};
module.exports._teste = { trocar: (w) => { webpush = w; }, subValida, vapid, mensagem, cobrancas, semanal, domingo };
