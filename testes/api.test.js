const test = require('node:test'), assert = require('node:assert'), crypto = require('node:crypto');
const { execSync } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cert'));
execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k.pem -out ${dir}/c.pem -days 2 -subj /CN=t`, { stdio: 'ignore' });
const k = fs.readFileSync(dir + '/k.pem', 'utf8'), c = fs.readFileSync(dir + '/c.pem', 'utf8');
Object.assign(process.env, { FIREBASE_PROJECT_ID: 'proj', EMAIL_PERMITIDO: 'eu@x.com', PLUGGY_CLIENT_ID: 'a', PLUGGY_CLIENT_SECRET: 'b' });
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), agora = Math.floor(Date.now() / 1000);
const token = (x, alg) => { const t = b({ alg: alg || 'RS256', kid: 'k1' }) + '.' + b({ aud: 'proj', iss: 'https://securetoken.google.com/proj', sub: 'u', iat: agora - 5, exp: agora + 999, email: 'eu@x.com', email_verified: true, ...x }); return t + '.' + crypto.sign('RSA-SHA256', Buffer.from(t), k).toString('base64url'); };
const ID = '11111111-2222-3333-4444-555555555555';
const DELA = '99999999-2222-3333-4444-555555555555';
let chamadas = [], auth = [];
global.fetch = async (u, o) => {
  chamadas.push(u); const ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (u.includes('googleapis')) return ok({ k1: c });
  if (u.endsWith('/auth')) { const a = auth.shift(); return a ? { ok: false, status: a[0], json: async () => ({ codeDescription: a[1] }) } : ok({ apiKey: JSON.parse(o.body).clientId }); }
  if (u.includes('/items/') && u.endsWith(DELA) && o.headers['X-API-KEY'] !== 'dela') return { ok: false, status: 404, json: async () => ({}) };
  if (u.includes('/items/')) return ok({ status: 'UPDATED', connector: { name: 'MeuPluggy' }, lastUpdatedAt: '2026-12-19T10:00:00Z' });
  if (u.includes('/accounts')) return ok({ results: [{ id: ID, type: 'CREDIT', name: 'Cartão', number: '1234567812349876', balance: 10, taxNumber: '123', owner: 'X', creditData: { balanceCloseDate: '2026-12-03T00:00:00.000Z', balanceDueDate: '2026-12-10T00:00:00.000Z' } }] });
  return u.includes('after=') ? ok({ next: null, results: [{ id: 't2', date: '2026-12-02T01:30:00.000Z', amount: -30, description: 'Estorno' }] })
    : ok({ next: '?accountId=1&after=ab%2Bc%3D', results: [{ id: 't1', date: '2026-12-02T00:00:00.000Z', amount: 100, type: 'DEBIT', description: 'Loja', status: 'PENDING', creditCardMetadata: { installmentNumber: 2, totalInstallments: 5, billForecastDate: '2027-01' } }] });
};
const api = require('../api/pluggy.js');
const pedir = async (body, t) => { const r = { h: {}, setHeader() {}, status(s) { this.s = s; return this; }, json(j) { this.j = j; return this; } }; await api({ method: 'POST', headers: { authorization: 'Bearer ' + t }, body }, r); return r; };

test('recusa login ausente, vencido, adulterado, de outro projeto ou de outro e-mail', async () => {
  for (const t of ['', 'a.b.c', token({ exp: agora - 1 }), token({ aud: 'outro' }), token({}, 'none'), token({}).slice(0, -8) + 'AAAAAAAA']) assert.equal((await pedir({ acao: 'conexao', itemId: ID }, t)).s, 401);
  assert.equal((await pedir({}, token({ email: 'z@x.com' }))).s, 403); assert.equal((await pedir({}, token({ email_verified: false }))).s, 403);
  assert.ok(!chamadas.some(u => u.includes('pluggy.ai')), 'não chama a Pluggy sem login');
});
test('explica por que a Pluggy recusou e insiste em falha passageira', async () => {
  const p = () => pedir({ acao: 'conexao', itemId: ID }, token());
  auth = [[401, 'CLIENT_KEYS_UNAUTHORIZED']]; assert.match((await p()).j.erro, /não valem mais/);
  auth = [[401, 'CLIENT_SECRET_EXPIRED']]; assert.match((await p()).j.erro, /venceu/);
  auth = [[500, ''], [500, '']]; assert.match((await p()).j.erro, /fora do ar/);
  auth = [[500, '']]; assert.equal((await p()).s, 200);
});
test('conexão devolve só o necessário', async () => {
  const r = await pedir({ acao: 'conexao', itemId: ID }, token()); assert.equal(r.s, 200);
  assert.deepEqual([r.j.contas[0].final, r.j.contas[0].fecha, r.j.contas[0].vence], ['9876', 3, 10]); assert.ok(!JSON.stringify(r.j).includes('taxNumber'));
  assert.equal((await pedir({ acao: 'conexao', itemId: '../x' }, token())).s, 400);
});
test('lançamentos: páginas, sinais, parcela e fuso', async () => {
  const r = await pedir({ acao: 'lancamentos', contaId: ID, desde: '2026-01-01', cartao: true }, token()); const l = r.j.lancamentos;
  assert.deepEqual(l[0], { id: 't1', data: '2026-12-02', valor: -100, desc: 'Loja', pendente: true, parcela: { n: 2, total: 5 }, mesFatura: '2027-01' });
  assert.deepEqual([l[1].valor, l[1].data], [30, '2026-12-01']); assert.ok(chamadas.some(u => u.includes('after=ab%2Bc%3D')));
});
test('conta: o tipo define o sinal', () => {
  assert.equal(api._teste.lancamento({ type: 'DEBIT', amount: 50, date: '2026-12-01', description: 'x' }).valor, -50);
  assert.equal(api._teste.lancamento({ type: 'CREDIT', amount: 50, date: '2026-12-01', description: 'x' }).valor, 50);
});

test('banco de outra pessoa: explica o que falta e depois acha com as chaves dela', async () => {
  const p = (x) => pedir({ acao: 'conexao', itemId: DELA, ...x }, token());
  assert.match((await p()).j.erro, /PLUGGY_CLIENT_ID_2/);
  process.env.PLUGGY_CLIENT_ID_2 = 'dela'; assert.match((await p()).j.erro, /Faltam PLUGGY_CLIENT_ID_2/);
  process.env.PLUGGY_CLIENT_SECRET_2 = 's';
  const r = await p(); assert.equal(r.s, 200); assert.equal(r.j.titular, 2);
  assert.equal((await pedir({ acao: 'conexao', itemId: ID }, token())).j.titular, 1);
  assert.equal((await p({ titular: 1 })).j.titular, 2, 'acha mesmo com a dica errada');
  assert.equal((await pedir({ acao: 'lancamentos', contaId: ID, desde: '2026-01-01', titular: 2 }, token())).s, 200);
});
