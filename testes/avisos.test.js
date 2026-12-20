const test = require('node:test'), assert = require('node:assert'), crypto = require('node:crypto');
const webpush = require('web-push');
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
Object.assign(process.env, { FIREBASE_PROJECT_ID: 'proj', CHAVE_MESTRA: 'k'.repeat(40), CRON_SECRET: 'segredo-do-cron-123' });
const cel = crypto.createECDH('prime256v1'); cel.generateKeys();
const sub = (h) => ({ endpoint: `https://${h}/abc`, keys: { p256dh: cel.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } });
const mes = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7), sv = (o) => ({ stringValue: JSON.stringify(o) }), mp = (o) => ({ mapValue: { fields: o } });
const banco = {}; let saidas = [], escritas = [], quebra = null;
banco['/usuarios/ana'] = { push: mp({ a1: sv(sub('fcm.googleapis.com')), a2: sv(sub('evil.example.com')) }) };
banco['/usuarios/ana/dados/geral'] = { json: sv({ contas: [{ id: 'b', tipo: 'banco' }], limites: { delivery: 100 }, config: { teto: 1000 } }) };
const lanc = (id, v) => ({ [id]: sv({ id, conta: 'b', data: mes + '-01', desc: 'IFOOD', valor: v, categoria: 'delivery', origem: 'ofx' }) });
let tx = lanc('t1', -90);
global.fetch = async (u, o) => {
  const ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (u.includes('oauth2')) return ok({ access_token: 'x' });
  const c = u.split('/documents')[1];
  if (c === ':runQuery') return ok([{ document: { name: 'x/usuarios/ana', fields: banco['/usuarios/ana'] } }, { readTime: 'z' }]);
  if (o && o.method === 'PATCH') { escritas.push([c, JSON.parse(o.body)]); if (c.endsWith('/dados/avisos')) banco[c] = JSON.parse(o.body).fields; return ok({}); }
  if (c.includes('/meses')) return ok({ documents: [{ fields: { tx: mp(tx) } }] });
  return banco[c] ? ok({ fields: banco[c] }) : { ok: false, status: 404, json: async () => ({}) };
};
const falso = { sendNotification: async (s, corpo, op) => { if (quebra) throw Object.assign(new Error('x'), { statusCode: quebra }); webpush.generateRequestDetails(s, corpo, { ...op, timeout: undefined }); saidas.push([s.endpoint, JSON.parse(corpo)]); } };
const api = require('../api/avisos.js'); api._teste.trocar(falso);
const get = async (h) => { const r = { setHeader() {}, status(s) { this.s = s; return this; }, json(j) { this.j = j; return this; } }; await api({ method: 'GET', headers: h ? { authorization: h } : {} }, r); return r; }, OK = 'Bearer segredo-do-cron-123';

test('só a Vercel chama a verificação', async () => {
  for (const h of [null, 'Bearer errado', 'Bearer ']) assert.equal((await get(h)).s, 401);
  assert.match((await get(OK)).j.erro, /FIREBASE_SERVICE_ACCOUNT/);
  process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ client_email: 'a@b', private_key: privateKey, project_id: 'proj' });
});
test('avisa uma vez em 80%, outra em 100%, sem valores e só em serviço conhecido', async () => {
  let r = await get(OK); assert.deepEqual(r.j, { pessoas: 1, enviados: 1, falhas: 0 });
  assert.equal(saidas.length, 1); assert.ok(saidas[0][0].includes('fcm.googleapis.com')); assert.match(saidas[0][1].texto, /Delivery já usou 90%/); assert.ok(!/R\$/.test(JSON.stringify(saidas[0][1])));
  assert.equal((await get(OK)).j.enviados, 0);
  tx = { ...tx, ...lanc('t2', -20) }; assert.equal((await get(OK)).j.enviados, 1); assert.equal(saidas[1][1].titulo, 'Limite atingido');
});
test('aparelho que sumiu sai da lista e o aviso não é dado como enviado', async () => {
  delete banco['/usuarios/ana/dados/avisos']; quebra = 410; escritas = []; assert.equal((await get(OK)).j.enviados, 0);
  assert.equal(escritas.length, 1); assert.ok(decodeURIComponent(escritas[0][0]).endsWith('push.`a1`')); quebra = null;
});
test('endereços aceitos e chave estável', () => {
  const { subValida, vapid } = api._teste;
  assert.ok(subValida(sub('web.push.apple.com')) && subValida(sub('updates.push.services.mozilla.com')) && subValida(sub('wns2-x.notify.windows.com')));
  for (const h of ['fcm.googleapis.com.evil.com', 'evil.com/fcm.googleapis.com', 'localhost', 'xfcm.googleapis.com']) assert.ok(!subValida(sub(h)), h);
  assert.equal(vapid().publicKey, vapid().publicKey); assert.equal(Buffer.from(vapid().publicKey, 'base64url').length, 65);
});
test('no dia da conta, pergunta se já pagou, uma vez por dia, sem o valor', async () => {
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  banco['/usuarios/ana/dados/geral'] = { json: sv({ contas: [], compromissos: [{ id: 'l', nome: 'Conta de luz', valor: 180.5, data: hoje }] }) }; delete banco['/usuarios/ana/dados/avisos']; tx = {}; saidas = [];
  assert.equal((await get(OK)).j.enviados, 1); assert.equal(saidas[0][1].titulo, 'Você já pagou Conta de luz?'); assert.equal(saidas[0][1].pagar, 'c:l'); assert.ok(!/180/.test(JSON.stringify(saidas[0][1])));
  assert.equal((await get(OK)).j.enviados, 0);
  const l = Array.from({ length: 6 }, (_, i) => ({ k: 'c:' + i, nome: 'C' + i, quando: hoje })); assert.equal(api._teste.cobrancas(l, hoje).length, 5);
});
test('resumo só no domingo, sem valores', () => {
  const { semanal, domingo } = api._teste; assert.ok(domingo('2026-12-20') && !domingo('2026-12-21'));
  const S = { contas: [{ id: 'b', tipo: 'banco' }], config: { teto: 1000, renda: 2000 }, titulares: [], tx: [{ id: '1', conta: 'b', data: '2026-12-15', desc: 'IFOOD', valor: -300, categoria: 'delivery' }] };
  const m = semanal(S, '2026-12-20'); assert.match(m.texto, /30% do teto e está no ritmo.*Delivery/); assert.ok(!/R\$|300/.test(m.texto)); assert.equal(semanal({ ...S, tx: [] }, '2026-12-20'), null);
});
