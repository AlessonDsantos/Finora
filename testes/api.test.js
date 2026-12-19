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
let invest = true, DONA = null, chamadas = [], auth = [];
global.fetch = async (u, o) => {
  chamadas.push(u); const ok = (j) => ({ ok: true, status: 200, json: async () => j });
  if (u.includes('googleapis')) return ok({ k1: c });
  if (u.endsWith('/auth')) { const a = auth.shift(); return a ? { ok: false, status: a[0], json: async () => ({ codeDescription: a[1] }) } : ok({ apiKey: JSON.parse(o.body).clientId }); }
  if (u.includes('/items/') && u.endsWith(DELA) && o.headers['X-API-KEY'] !== DONA) return { ok: false, status: 404, json: async () => ({}) };
  if (u.includes('/items/')) return ok({ status: 'UPDATED', connector: { name: 'MeuPluggy' }, lastUpdatedAt: '2026-12-19T10:00:00Z' });
  if (u.includes('/v2/investments')) return invest ? ok({ results: [{ id: 'i1', name: 'Caixinha', balance: 250, status: 'ACTIVE', currencyCode: 'BRL', owner: 'X' }, { id: 'i2', name: 'Velho', balance: 0 }] }) : { ok: false, status: 403, json: async () => ({}) };
  if (u.includes('/accounts')) return ok({ results: [{ id: ID, type: 'CREDIT', name: 'Cartão', number: '1234567812349876', balance: 10, taxNumber: '123', owner: 'X', creditData: { balanceCloseDate: '2026-12-03T00:00:00.000Z', balanceDueDate: '2026-12-10T00:00:00.000Z' } }] });
  return u.includes('after=') ? ok({ next: null, results: [{ id: 't2', date: '2026-12-02T01:30:00.000Z', amount: -30, description: 'Estorno' }] })
    : ok({ next: '?accountId=1&after=ab%2Bc%3D', results: [{ id: 't1', date: '2026-12-02T00:00:00.000Z', amount: 100, type: 'DEBIT', description: 'Loja', status: 'PENDING', creditCardMetadata: { installmentNumber: 2, totalInstallments: 5, billForecastDate: '2027-01' } }] });
};
const api = require('../api/pluggy.js');
const pedir = async (body, t) => { const r = { h: {}, setHeader() {}, status(s) { this.s = s; return this; }, json(j) { this.j = j; return this; } }; await api({ method: 'POST', headers: { authorization: 'Bearer ' + t }, body }, r); return r; };

test('recusa login ausente, vencido, adulterado, de outro projeto ou de outro e-mail', async () => {
  for (const t of ['', 'a.b.c', token({ exp: agora - 1 }), token({ aud: 'outro' }), token({}, 'none'), token({}).slice(0, -8) + 'AAAAAAAA']) assert.equal((await pedir({ acao: 'conexao', itemId: ID }, t)).s, 401);
  assert.equal((await pedir({ acao: 'conexao', itemId: ID }, token({ email: 'z@x.com' }))).s, 400, 'outro e-mail não usa as chaves antigas'); assert.equal((await pedir({ acao: 'migrar' }, token({ email: 'z@x.com' }))).j.selo, null); assert.equal((await pedir({}, token({ email_verified: false }))).s, 403);
  assert.ok(!chamadas.some(u => u.includes('pluggy.ai')), 'não chama a Pluggy sem login');
});
test('explica por que a Pluggy recusou e insiste em falha passageira', async () => {
  const p = () => pedir({ acao: 'conexao', itemId: ID }, token());
  auth = [[401, 'CLIENT_KEYS_UNAUTHORIZED']]; assert.match((await p()).j.erro, /não aceitou/);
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

test('chaves dentro do Finora: criptografadas, presas ao login e testadas antes de guardar', async () => {
  const A = 'aaaaaaaa-0000-0000-0000-000000000001', B = 'bbbbbbbb-0000-0000-0000-000000000002', seg = 'segredo-muito-secreto-123', u = (n) => token({ sub: n, email: n + '@x.com' });
  const g = (id, n, s) => pedir({ acao: 'chaves', clientId: id, clientSecret: s || seg }, u(n));
  delete process.env.CHAVE_MESTRA; assert.match((await g(A, 'ana')).j.erro, /CHAVE_MESTRA/);
  process.env.CHAVE_MESTRA = 'm'.repeat(40);
  assert.match((await g('abc', 'ana')).j.erro, /Client ID/); assert.match((await g(A, 'ana', 'curto')).j.erro, /incompleto/);
  auth = [[401, 'CLIENT_KEYS_UNAUTHORIZED']]; assert.match((await g(A, 'ana')).j.erro, /não aceitou/);
  const a = await g(A, 'ana'), b = await g(B, 'ana'); assert.equal(a.s, 200); assert.equal(a.j.final, '0001');
  assert.ok(!JSON.stringify(a.j).includes(seg) && !Buffer.from(a.j.selo.split('.')[3], 'base64url').toString('latin1').includes('segredo'));
  const c = (selos, n, itemId) => pedir({ acao: 'conexao', itemId: itemId || ID, selos }, u(n));
  assert.equal((await c([a.j.selo], 'ana')).j.titular, 0);
  assert.match((await c([a.j.selo], 'bia')).j.erro, /Não consegui abrir/, 'selo roubado não serve em outro login');
  const p = a.j.selo.split('.'); p[3] = p[3].slice(0, -3) + 'AAA'; assert.equal((await c([p.join('.')], 'ana')).s, 400);
  assert.match((await c([a.j.selo], 'ana', A)).j.erro, /Este é o Client ID/);
  assert.match((await c([a.j.selo], 'ana', DELA)).j.erro, /adicione as chaves dela/);
  DONA = B; assert.equal((await c([a.j.selo, b.j.selo], 'ana', DELA)).j.titular, 1, 'acha de quem é o banco');
  assert.equal((await pedir({ acao: 'lancamentos', contaId: ID, desde: '2026-01-01', selo: b.j.selo }, u('ana'))).s, 200);
  assert.equal((await pedir({ acao: 'lancamentos', contaId: ID, desde: '2026-01-01' }, u('ana'))).s, 400);
  assert.equal((await pedir({ acao: 'lancamentos', contaId: ID, desde: '2026-01-01', selo: b.j.selo }, u('bia'))).s, 400);
  const m = await pedir({ acao: 'migrar' }, token()); assert.ok(m.j.selo); assert.equal((await pedir({ acao: 'conexao', itemId: ID, selos: [m.j.selo] }, token())).s, 200);
});
test('saldo guardado vem quando o banco informa e não atrapalha quando não informa', async () => {
  const p = () => pedir({ acao: 'conexao', itemId: ID }, token());
  assert.deepEqual((await p()).j.invest, [{ id: 'i1', nome: 'Caixinha', saldo: 250 }]);
  invest = false; const r = await p(); assert.equal(r.s, 200); assert.equal(r.j.invest, null); assert.equal(r.j.contas.length, 1); invest = true;
});
