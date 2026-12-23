// Rodar: node --test testes/*.test.js
const test = require('node:test'), assert = require('node:assert');
const N = require('../js/nucleo.js');
const base = (x) => ({ contas: [{ id: 'b', tipo: 'banco' }, { id: 's', tipo: 'banco' }, { id: 'c', tipo: 'cartao', fecha: 3, vence: 10 }], tx: [], recorrentes: [], parcelamentos: [], regras: [], config: {}, ...x });
let i = 0;
const tx = (conta, data, valor, desc, categoria, x) => ({ id: 'x' + (++i), conta, data, valor, desc, categoria, origem: 'ofx', ...x });

test('números brasileiros e americanos', () => {
  for (const [a, b] of [['1.234,56', 1234.56], ['-12.50', -12.5], ['R$ 1.234', 1234], ['1,234.56', 1234.56], ['(12,00)', -12], ['R$ -5,90', -5.9], ['\u221212,30', -12.3], ['150,00 D', -150]]) assert.equal(N.numero(a), b, a);
  assert.ok(Number.isNaN(N.numero('')));
});
test('meses viram o ano', () => { assert.equal(N.somaMes('2026-12', 1), '2027-01'); assert.equal(N.somaMes('2026-01', -1), '2025-12'); assert.equal(N.difMes('2026-11', '2027-02'), 3); });
test('OFX sem fechamento de tags e em Latin-1', () => {
  const t = Buffer.from('<OFX><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203120000[-3:BRT]<TRNAMT>-1.234,50<FITID>1<MEMO>PADARIA S\u00c3O JO\u00c3O &amp; CIA\n</STMTTRN><STMTTRN><DTPOSTED>20261205<TRNAMT>3500.00<FITID>2<NAME>SALARIO\n</STMTTRN></OFX>', 'latin1');
  const r = N.lerOFX(N.textoDe(t));
  assert.equal(r.lancamentos.length, 2);
  assert.deepEqual([r.lancamentos[0].valor, r.lancamentos[0].data, r.lancamentos[0].desc], [-1234.5, '2026-12-03', 'PADARIA SÃO JOÃO & CIA']);
});
test('OFX com FITID repetido não perde lançamento', () => {
  const r = N.lerOFX('<STMTTRN><DTPOSTED>20261203<TRNAMT>-5<FITID>0<MEMO>A</STMTTRN><STMTTRN><DTPOSTED>20261203<TRNAMT>-6<FITID>0<MEMO>B</STMTTRN>');
  const S = base(); const l = N.prepararImportacao(S, r.lancamentos, S.contas[0]);
  assert.equal(N.conciliar([], l).novos.length, 2);
});
test('CSV Nubank cartão: sinal invertido, parcela e pagamento', () => {
  const r = N.lerCSV('date,title,amount\n2026-11-20,Loja X - Parcela 3/10,120.00\n2026-11-21,iFood,45.90\n2026-11-25,Pagamento recebido,-900.00\n');
  assert.ok(N.faturaInvertida(r.lancamentos));
  const S = base(), l = N.prepararImportacao(S, r.lancamentos, S.contas[2], { inverter: true, mesFatura: '2026-12' });
  assert.deepEqual(l[0].parcela, { n: 3, total: 10 }); assert.equal(l[0].valor, -120);
  assert.equal(l[1].categoria, 'delivery'); assert.equal(l[2].categoria, 'fatura');
});
test('CSV Nubank conta e CSV com crédito/débito separados', () => {
  const a = N.lerCSV('Data,Valor,Identificador,Descrição\n05/12/2026,-30.00,abc,"Compra no débito - Padaria, do Zé"\n');
  assert.deepEqual([a.lancamentos[0].valor, a.lancamentos[0].data, a.lancamentos[0].extId], [-30, '2026-12-05', 'abc']);
  const b = N.lerCSV('EXTRATO CONTA\nAgencia;1\nData;Descrição;Crédito (R$);Débito (R$);Saldo (R$)\n05/12/2026;SALARIO;3.000,00;;3.100,00\n06/12/2026;ENEL;;-150,20;2.949,80\n');
  assert.deepEqual(b.lancamentos.map(x => x.valor), [3000, -150.2]);
});
test('importar duas vezes não duplica, mas compras iguais no mesmo dia ficam', () => {
  const S = base(), csv = 'Data;Descrição;Valor\n05/12/2026;CAFE;-5,00\n05/12/2026;CAFE;-5,00\n';
  const im = () => N.prepararImportacao(S, N.lerCSV(csv).lancamentos, S.contas[0], { origem: 'csv' });
  const a = N.conciliar(S.tx, im()); S.tx.push(...a.novos); assert.equal(S.tx.length, 2);
  const b = N.conciliar(S.tx, im()); assert.equal(b.novos.length, 0); assert.equal(b.repetidos.length, 2);
});
test('Open Finance não repete o que veio por arquivo e preserva a categoria escolhida', () => {
  const S = base(); S.tx.push(tx('b', '2026-12-05', -50, 'LOJA ABC', 'lazer', { catManual: true }));
  const r = N.aplicarPluggy(S, S.contas[0], [{ id: 'u1', data: '2026-12-06', valor: -50, desc: 'Loja Abc' }, { id: 'u2', data: '2026-12-06', valor: -9, desc: 'Uber' }], '2026-11-01');
  assert.equal(r.novos.length, 1); assert.equal(S.tx.length, 2); assert.equal(S.tx[0].categoria, 'lazer');
  N.aplicarPluggy(S, S.contas[0], [{ id: 'u1', data: '2026-12-06', valor: -50, desc: 'Loja Abc' }], '2026-11-01');
  assert.equal(S.tx.length, 1, 'lançamento apagado pelo banco some');
  N.aplicarPluggy(S, S.contas[0], [], '2026-11-01'); assert.equal(S.tx.length, 1, 'resposta vazia não apaga nada');
});
test('fatura não conta em dobro; sem compras do cartão, conta', () => {
  const S = base({ tx: [tx('b', '2026-12-05', 4000, 'SALARIO', 'salario'), tx('b', '2026-12-10', -500, 'PAGAMENTO DE FATURA', 'fatura')] });
  assert.equal(N.resumo(S, '2026-12').saiu, 500);
  S.tx.push(tx('c', '2026-12-02', -300, 'MERCADO', 'mercado'), tx('c', '2026-12-03', 50, 'ESTORNO', 'estorno'), tx('c', '2026-12-10', 500, 'PAGAMENTO RECEBIDO', 'fatura'));
  const r = N.resumo(S, '2026-12'); assert.equal(r.saiu, 250); assert.equal(r.entrou, 4000); assert.equal(r.resultado, 3750);
});
test('transferência entre contas próprias é neutra', () => {
  const S = base({ tx: [tx('b', '2026-12-05', -700, 'PIX ENVIADO', 'pessoas'), tx('s', '2026-12-05', 700, 'PIX RECEBIDO', 'entradas'), tx('b', '2026-12-05', -700, 'PIX ENVIADO JOSE', 'pessoas')] });
  N.marcarTransferencias(S); const r = N.resumo(S, '2026-12'); assert.equal(r.entrou, 0); assert.equal(r.saiu, 700);
});
test('fatura em que a compra cai', () => {
  const c = { fecha: 3, vence: 10 }; assert.equal(N.mesDaFatura('2026-12-02', c), '2026-12'); assert.equal(N.mesDaFatura('2026-12-03', c), '2027-01');
  const d = { fecha: 25, vence: 5 }; assert.equal(N.mesDaFatura('2026-12-24', d), '2027-01'); assert.equal(N.mesDaFatura('2026-12-26', d), '2027-02');
});
test('parcelas: junta as vistas, projeta as próximas e não repete a manual', () => {
  const S = base({ tx: [tx('c', '2026-09-20', -100, 'TV 2/6', 'compras', { parcela: { n: 2, total: 6 }, mesFatura: '2026-11' }), tx('c', '2026-09-20', -100, 'TV 3/6', 'compras', { parcela: { n: 3, total: 6 }, mesFatura: '2026-12' })],
    parcelamentos: [{ id: 'm', nome: 'Tv', total: 6, valor: 100, inicio: '2026-10', conta: 'c' }, { id: 'n', nome: 'Sofá', total: 3, valor: 50, inicio: '2026-12', conta: 'c' }] });
  const p = N.parcelamentos(S, '2026-12-19'); assert.equal(p.length, 2);
  const tv = p.find(x => x.auto); assert.deepEqual([tv.atual, tv.faltam, tv.restante, tv.fim], [3, 3, 300, '2027-03']);
  assert.deepEqual(N.futuro(S, '2026-12-19', 4).map(f => f.parcelas), [150, 150, 100, 0]);
  assert.equal(N.aVencer(S, '2026-12-19').length, 1);
});
test('recorrentes: acha assinatura, ignora compra frequente', () => {
  const S = base(); for (const m of ['09', '10', '11', '12']) { S.tx.push(tx('c', `2026-${m}-08`, m === '12' ? -50 : -44.9, 'NETFLIX.COM', 'assinaturas')); for (const d of ['03', '12', '25']) S.tx.push(tx('c', `2026-${m}-${d}`, -20, 'PADARIA', 'restaurante')); S.tx.push(tx('b', `2026-${m}-05`, -1200, 'ALUGUEL IMOBILIARIA', 'moradia')); }
  assert.equal(N.sugerirRecorrentes(S, '2026-12-26').length, 0, 'empresas conhecidas não perguntam'); N.acharContas(S, '2026-12-26'); assert.deepEqual(S.recorrentes.map(x => x.tipo).sort(), ['assinaturas', 'fixas']);
  assert.equal(N.aumentos(S).length, 1); assert.equal(N.resumo(S, '2026-12').grupos.assinaturas, 50);
});
test('pode gastar desconta o que ainda vai vencer', () => {
  const S = base({ config: { renda: 3000 }, tx: [tx('b', '2026-12-02', -500, 'MERCADO', 'mercado')], recorrentes: [{ id: 'r', nome: 'Aluguel', valor: 1000, dia: 28, tipo: 'fixas' }] });
  const p = N.podeGastar(S, '2026-12-19'); assert.equal(p.valor, 1500); assert.equal(p.dias, 13);
});
test('categorias comuns', () => {
  const S = base(), c = (d, v, k) => N.classificar(S, { desc: d, valor: v }, S.contas[k || 0]);
  assert.equal(c('MERCADO PAGO *LOJA', -5), 'compras'); assert.equal(c('SUPERMERCADO DIA', -5), 'mercado'); assert.equal(c('UBER *TRIP', -5), 'transporte'); assert.equal(c('UBER EATS', -5), 'delivery');
  assert.equal(c('Transferência enviada pelo Pix - FULANO', -5), 'pessoas'); assert.equal(c('Aplicação RDB', -5), 'guardado'); assert.equal(c('Pagamento recebido', 5, 2), 'fatura');
  S.regras = [{ chave: 'FULANO', categoria: 'moradia' }]; assert.equal(c('Transferência enviada pelo Pix - FULANO', -5), 'moradia');
});
test('nomes dos dois donos são reconhecidos', () => {
  const S = base({ config: { nome: 'José da Silva, Maria de Souza' } }), c = (d) => N.classificar(S, { desc: d, valor: -5 }, S.contas[0]);
  assert.equal(c('Pix enviado - MARIA DE SOUZA'), 'transferencia'); assert.equal(c('Pix enviado - JOSE DA SILVA'), 'transferencia'); assert.equal(c('Pix enviado - PEDRO LIMA'), 'pessoas');
});
test('filtro por pessoa: cada um fecha certo e a casa não conta o Pix entre os dois', () => {
  const T = 'transferencia', S = base({ titulares: [{ id: 'J', nome: 'João Prado' }, { id: 'M', nome: 'Mara Prado' }], contas: [{ id: 'j1', tipo: 'banco' }, { id: 'j2', tipo: 'banco', titular: 'J' }, { id: 'm', tipo: 'banco', titular: 'M' }, { id: 'solta', tipo: 'banco' }],
    conexoes: [{ titular: 'J', mapa: { x: 'j1' } }], recorrentes: [{ id: 'r', nome: 'Aluguel', chave: 'ALUGUEL', valor: 1000, dia: 8, tipo: 'fixas' }], parcelamentos: [{ id: 'p', nome: 'Sofá', total: 3, valor: 50, inicio: '2026-12', titular: 'M' }],
    tx: [tx('j1', '2026-12-05', 4000, 'SALARIO', 'salario'), tx('m', '2026-12-05', 2000, 'SALARIO', 'salario'), tx('j1', '2026-12-08', -1000, 'ALUGUEL', 'moradia'), tx('m', '2026-12-08', -300, 'MERCADO', 'mercado'),
      tx('j1', '2026-12-10', -200, 'PIX ENVIADO MARA PRADO', T), tx('m', '2026-12-10', 200, 'PIX RECEBIDO', T), tx('j1', '2026-12-11', -700, 'PIX ENVIADO', T), tx('j2', '2026-12-11', 700, 'PIX RECEBIDO', T), tx('solta', '2026-12-11', -9, 'X', 'outros')] });
  const c = N.resumo(S, '2026-12'), j = N.resumo(N.visao(S, 'J'), '2026-12'), m = N.resumo(N.visao(S, 'M'), '2026-12');
  assert.equal(c.resultado, 4691); assert.deepEqual(c.entre, {});
  assert.deepEqual(j.entre, { M: -200 }); assert.equal(j.resultado, 2800); assert.deepEqual(m.entre, { J: 200 }); assert.equal(m.resultado, 1900);
  assert.equal(N.arred(j.resultado + m.resultado - 9), c.resultado, 'as partes somam a casa');
  assert.equal(N.visao(S, 'J').recorrentes.length, 1); assert.equal(N.visao(S, 'M').recorrentes.length, 0); assert.equal(N.futuro(N.visao(S, 'M'), '2026-12-19', 1)[0].parcelas, 50);
  S.titulares[0].renda = 4500; S.titulares[1].renda = 2500; assert.equal(N.rendaPrevista(S, '2026-12'), 7000); assert.equal(N.rendaPrevista(N.visao(S, 'M'), '2026-12'), 2500);
  assert.equal(N.podeGastar(N.visao(S, 'M'), '2026-12-19').valor, 2350);
});
test('a mesma assinatura das duas pessoas vira duas sugestões', () => {
  const S = base({ titulares: [{ id: 'J', nome: 'A B' }, { id: 'M', nome: 'C D' }], contas: [{ id: 'j', tipo: 'cartao', titular: 'J' }, { id: 'm', tipo: 'cartao', titular: 'M' }] });
  for (const k of ['10', '11', '12']) for (const c of ['j', 'm']) S.tx.push(tx(c, `2026-${k}-08`, -23.9, 'SPOTIFY', 'assinaturas'));
  N.acharContas(S, '2026-12-19'); assert.deepEqual(S.recorrentes.map(x => x.titular).sort(), ['J', 'M']); assert.equal(N.resumo(S, '2026-12').grupos.assinaturas, 47.8); assert.equal(N.aVencer(S, '2026-12-19').length, 0); assert.equal(N.visao(S, 'M').recorrentes.length, 1);
});
test('nome do gasto sem o prefixo do banco, e regra antiga continua valendo', () => {
  const nm = (d) => N.nomeLimpo({ desc: d });
  assert.equal(nm('DEBITO VISA ELECTRON BRASIL   06/12 PADARIA REAL'), 'PADARIA REAL'); assert.equal(nm('Compra no débito - Mercado Bom'), 'Mercado Bom'); assert.equal(nm('COMPRA CARTAO DEB MC 05/12 LOJA X'), 'LOJA X');
  assert.equal(nm('DEBORA MODAS'), 'DEBORA MODAS'); assert.equal(nm('PIX ENVIADO     JOSE LIMA'), 'Pix para Jose Lima'); assert.equal(nm('DEBITO VISA'), 'DEBITO VISA');
  assert.equal(N.chave('DEBITO VISA ELECTRON BRASIL 06/12 PADARIA REAL'), 'PADARIA REAL');
  const S = base({ regras: [{ chave: 'DEBITO VISA ELECTRON BRASIL PADARIA REAL', categoria: 'lazer' }] });
  assert.equal(N.classificar(S, { desc: 'DEBITO VISA ELECTRON BRASIL 09/12 PADARIA REAL', valor: -5 }, S.contas[0]), 'lazer');
});
test('teto e limites: níveis, e cada aviso uma vez só', () => {
  const S = base({ limites: { delivery: 100, mercado: 1000 }, config: { teto: 500 }, tx: [tx('b', '2026-12-02', -85, 'IFOOD', 'delivery'), tx('b', '2026-12-03', -100, 'SUPER', 'mercado')] });
  assert.deepEqual(N.limitesDoMes(S, '2026-12').map(x => [x.id, x.nivel]), [['teto', 0], ['cat:delivery', 80], ['cat:mercado', 0]]);
  let a = N.alertasNovos(S, '2026-12', null); assert.deepEqual(a.novos.map(x => x.id), ['cat:delivery']);
  assert.equal(N.alertasNovos(S, '2026-12', a.vistos).novos.length, 0);
  S.tx.push(tx('b', '2026-12-04', -15, 'IFOOD', 'delivery')); a = N.alertasNovos(S, '2026-12', a.vistos); assert.deepEqual(a.novos.map(x => x.nivel), [100]);
  assert.equal(N.alertasNovos(S, '2026-12', { mes: '2026-11', niveis: { 'cat:delivery': 100 } }).novos.length, 1, 'mês novo avisa de novo');
});
test('reserva: acompanha movimentos, ou usa o saldo do banco', () => {
  const g = (d, v) => tx('b', d, v, 'APLICACAO', 'guardado'), S = base({ tx: [g('2026-11-05', -400), g('2026-12-10', -100)] });
  assert.equal(N.reserva(S, '2026-12').definida, false);
  N.informarReserva(S, 1000, '2026-12-10'); S.reserva.meta = 2000; assert.equal(N.reserva(S, '2026-12').total, 1000);
  S.tx.push(g('2026-12-10', -50), g('2026-12-15', 200)); const r = N.reserva(S, '2026-12'); assert.equal(r.total, 850); assert.equal(r.noMes, -50);
  S.conexoes = [{ banco: 'Nu', invest: [{ id: 'a', nome: 'A', saldo: 700 }, { id: 'b', nome: 'B', saldo: 90 }] }]; S.reserva.fora = ['b']; S.reserva.outro = 30;
  const q = N.reserva(S, '2026-12'); assert.equal(q.total, 730); assert.equal(q.doBanco, true);
});
test('composição soma igual ao resumo', () => {
  const S = base({ tx: [tx('b', '2026-12-05', 4000, 'SALARIO', 'salario'), tx('b', '2026-12-08', -1000, 'ALUGUEL', 'moradia'), tx('c', '2026-12-02', -90, 'IFOOD A', 'delivery'), tx('c', '2026-12-04', -10, 'IFOOD B', 'delivery'), tx('c', '2026-12-05', 20, 'ESTORNO', 'estorno'), tx('c', '2026-12-04', -50, 'TV 2/6', 'compras', { parcela: { n: 2, total: 6 }, mesFatura: '2026-12' })] });
  const c = N.composicao(S, '2026-12'), r = N.resumo(S, '2026-12');
  for (const g of Object.keys(r.grupos)) assert.equal(N.soma(c[g], x => x.valor), r.grupos[g], g);
  assert.equal(c.entrou[0].valor, 4000); assert.deepEqual([c.dia[0].nome, c.dia[0].vezes], ['Delivery', 2]);
});
test('análise do mês atual: compara até o mesmo dia e estima o resto pelo mês passado', () => {
  const l = []; for (let i = 1; i <= 10; i++) l.push(tx('b', '2026-11-' + String(i * 3).padStart(2, '0'), -50, 'IFOOD', 'delivery')); // 6 até o dia 19, 4 depois
  for (let i = 1; i <= 8; i++) l.push(tx('b', '2026-12-' + String(i * 2).padStart(2, '0'), -50, 'IFOOD', 'delivery')); l.push(tx('b', '2026-11-01', -10, 'X', 'outros'));
  const a = N.analise(base({ tx: l }), '2026-12-19'), d = a.dicas[0];
  assert.equal(a.ant, '2026-11'); assert.equal(a.saiu, 400); assert.equal(a.saiuAnt, 310); assert.equal(d.economia, 200); assert.equal(d.limite, 400);
  assert.match(d.txt, /400.00|400/); assert.match(d.txt, /100.* a mais que em novembro até o dia 19/); assert.match(d.txt, /fecha em R\$ 600/);
});
test('análise: não sugere cortar saúde nem doação, e transferência não conta', () => {
  const l = ['2026-11', '2026-12'].flatMap(m => [tx('b', m + '-01', -700, 'IGREJA', 'doacoes'), tx('b', m + '-07', -500, 'DROGARIA', 'saude'), tx('b', m + '-09', -1390, 'PIX PARA MIM', 'transferencia'), tx('b', m + '-10', -30, 'NETFLIX', 'assinaturas'), tx('b', m + '-11', -20, 'SPOTIFY', 'assinaturas'), tx('b', m + '-12', -300, 'PIX ENVIADO JOSE', 'pessoas')]);
  const a = N.analise(base({ tx: l }), '2026-12-19'); assert.equal(a.saiu, 1550); assert.equal(a.total, 0); assert.deepEqual(a.dicas.map(d => d.id), ['assinaturas', 'pessoas']);
  assert.equal(N.analise(base({ tx: [] }), '2026-12-19').vazio, true);
});
test('Mercado: só supermercado; Livre, Pago e Bitcoin ficam fora mesmo com nome cortado', () => {
  const c = (d, b) => N.classificar(base({}), { desc: d, valor: -10, catBanco: b }, { id: 'c', tipo: 'cartao' });
  for (const d of ['MERCADOLIVRE*LOJA', 'MERCADO LIVRE', 'MERCADOLIVR', 'MERCADOLI', 'MERCADO L', 'MERCADO*LIVRE', 'MP *MERCADOLIVRE']) assert.equal(c(d, 'Groceries'), 'compras', d);
  for (const d of ['MERCADO PAGO', 'MERCADOPAG', 'MERCADO P', 'MERCPAGO', 'MERCADO BITCOIN', 'MERCADOPAGO*JOAO']) assert.notEqual(c(d, 'Groceries'), 'mercado', d);
  for (const d of ['SUPERMERCADO BOM', 'MERCADO LIMA', 'MERCADO PAO QUENTE', 'ATACADAO', 'ACOUGUE DO ZE', 'HORTIFRUTI X', 'MERCADOPAGO*SUPERMERCADO BOM', 'MERCADO DO JOSE']) assert.equal(c(d), 'mercado', d);
  assert.equal(c('MERCADOPAGO*PADARIA REAL'), 'restaurante');
});
test('contas a pagar: pergunta no dia, registra, adia e não repete', () => {
  const S = base({ tx: [], contas: [], limites: {}, compromissos: [{ id: 'x', nome: 'Conta de luz', valor: 180, data: '2026-12-19' }, { id: 'y', nome: 'Dentista', valor: 300, data: '2027-01-10' }], recorrentes: [{ id: 'r', nome: 'Aluguel', chave: 'ALUGUEL', valor: 900, dia: 18, tipo: 'fixas', criado: '2026-11-01' }, { id: 'n', nome: 'Curso', chave: 'CURSO', valor: 50, dia: 5, tipo: 'fixas', criado: '2026-12-10', perguntar: true }], baixas: {} });
  const ks = (h) => N.perguntas(S, h).map(x => x.k);
  assert.deepEqual(ks('2026-12-17'), ['r:r:2026-11']); assert.deepEqual(ks('2026-12-19'), ['r:r:2026-11', 'r:r:2026-12', 'c:x']);
  S.contas.push({ id: 'd', tipo: 'banco', nome: 'Dinheiro' });
  const q = (k, h) => N.agenda(S, h).find(x => x.k === k);
  const t = N.registrarPagamento(S, q('r:r:2026-11', '2026-12-19'), { data: '2026-12-19', valor: 900, conta: 'd' }); assert.equal(t.valor, -900);
  assert.deepEqual(ks('2026-12-19'), ['r:r:2026-12', 'c:x'], 'pagar novembro atrasado não dá baixa em dezembro');
  const l = N.registrarPagamento(S, q('c:x', '2026-12-19'), { data: '2026-12-19', valor: 175, conta: 'd' }); assert.equal(l.categoria, 'contas'); assert.equal(N.resumo(S, '2026-12').saiu, 1075);
  S.baixas['r:r:2026-12'] = { q: '2026-12-22' }; assert.deepEqual(ks('2026-12-21'), []); assert.deepEqual(ks('2026-12-22'), ['r:r:2026-12']); assert.equal(N.aVencer(S, '2026-12-21').some(x => x.k === 'r:r:2026-12' && x.adiada), true);
  S.tx = S.tx.filter(x => x !== l); assert.ok(ks('2026-12-22').includes('c:x'), 'apagou o gasto, volta a perguntar');
  assert.equal(N.futuro(S, '2026-12-19')[0].avulsas, 300);
  let v = {}; const env = (h) => { const r = N.novasPerguntas(S, h, { contas: v }); v = r.contas; return r.novas.length; };
  assert.deepEqual([env('2026-12-22'), env('2026-12-22'), env('2026-12-23'), env('2026-12-24'), env('2026-12-25')], [2, 0, 2, 2, 0]);
});
test('conta a pagar some quando o banco já trouxe, e parcela à mão dá baixa na certa', () => {
  const S = base({ tx: [tx('b', '2026-12-18', -180, 'PAGAMENTO BOLETO ENEL LUZ', 'contas')], compromissos: [{ id: 'x', nome: 'Luz Enel', valor: 180, data: '2026-12-19' }], parcelamentos: [{ id: 'p', nome: 'Sofá', valor: 100, total: 3, inicio: '2026-11', dia: 10, perguntar: true, criado: '2026-12-01' }], baixas: {} });
  const a = N.perguntas(S, '2026-12-19'); assert.deepEqual(a.map(x => [x.k, x.n]), [['p:p:2026-12', 2]]);
  const t = N.registrarPagamento(S, a[0], { data: '2026-12-19', valor: 100, conta: 'b' }); assert.deepEqual(t.parcela, { n: 2, total: 3 });
  assert.equal(N.perguntas(S, '2026-12-19').length, 0); assert.deepEqual(N.perguntas(S, '2027-01-10').map(x => x.n), [3]); assert.equal(N.resumo(S, '2026-12').grupos.parcelas, 100);
});
test('nome da casa: inteiro, cortado ou abreviado; sobrenome diferente é outra pessoa', () => {
  const n = 'MARIA KAREN GONZALES CANAMERO', a = 'ALESSON DIAS SANTOS', s = (k, x) => N.casaNome(k, x);
  for (const k of ['PIX ENVIADO MARIA KAREN GONZALES CANA', 'PIX ENVIADO MARIA KAREN GONZALES CANA 06/11', 'PIX MARIA KAREN GONZALES', 'PIX MARIA KAREN GONZALES CANAMERO - NU', 'PIX MARIA K G CANAMERO']) assert.ok(s(k, n), k);
  for (const k of ['PIX ALESSON D SANTOS', 'PIX ALESSON DIAS SAN']) assert.ok(s(k, a), k);
  for (const k of ['PIX MARIA KAREN', 'PIX MARIA KAREN SOUZA', 'PIX MARIA KAREN GONZALES LIMA', 'PIX MARIA', 'PIX VITOR DIAS']) assert.ok(!s(k, n), k);
  for (const k of ['PIX ALESSON DIAS COSTA', 'PIX ALESSON SANTOS', 'PIX VITOR DIAS SANTOS']) assert.ok(!s(k, a), k);
  const S = base({ contas: [{ id: 'b', tipo: 'banco', titular: 'p1' }, { id: 'k', tipo: 'banco', titular: 'p2' }], titulares: [{ id: 'p1', nome: 'Alesson' }, { id: 'p2', nome: 'Karen' }], config: { nome: 'Maria Karen Gonzales Canamero, Alesson Dias Santos' } });
  const t = tx('b', '2026-11-06', -540, 'PIX ENVIADO Maria Karen Gonzales Cana', ''); t.categoria = N.classificar(S, t, S.contas[0]); assert.equal(t.categoria, 'transferencia'); S.tx = [t];
  assert.equal(N.visao(S, 'p1').entre.get(t.id), 'p2'); assert.equal(N.resumo(S, '2026-11').saiu, 0);
});
test('compras voltam a ser uma só, com o que já estava salvo', () => {
  const c = (d, b) => N.classificar(base({}), { desc: d, valor: -10, catBanco: b }, { id: 'c', tipo: 'cartao' });
  for (const d of ['SHOPEE *X', 'RENNER', 'MAGAZINE LUIZA', 'LOJA DO ZE', 'BARBEARIA TOP']) assert.equal(c(d), 'compras', d); assert.equal(c('PAPELARIA SOL'), 'educacao'); assert.equal(c('TIO JOAO TRANSPORTE ESCOLAR'), 'educacao');
  const S = base({ tx: [tx('b', '2026-12-02', -22, 'X', 'online', { catManual: true }), tx('b', '2026-12-02', -5, 'Y', 'mercado')], regras: [{ chave: 'X', categoria: 'roupas' }], limites: { online: 100, casa: 50 } });
  assert.equal(N.juntarCompras(S).length, 1); assert.equal(S.tx[0].categoria, 'compras'); assert.equal(S.regras[0].categoria, 'compras'); assert.deepEqual(S.limites, { compras: 150 });
  for (const k of N.CATEGORIAS) assert.ok(N.ENTRA[k.id], 'falta explicar ' + k.id);
});
test('assinaturas cobradas entram e saem sozinhas, sem repetir', () => {
  const S = base({ tx: [tx('b', '2026-11-08', -20, 'DL SPOTIFY P4A51', 'assinaturas'), tx('b', '2026-12-08', -23.9, 'DL SPOTIFY P4A51', 'assinaturas'), tx('b', '2026-12-06', -6.5, 'EBN CAPCUT', 'assinaturas')], recorrentes: [], naoRecorrentes: ['EBN CAPCUT'] });
  assert.equal(N.acharContas(S, '2026-12-19'), true); assert.deepEqual(S.recorrentes.map(r => [r.valor, r.dia]), [[23.9, 8]]); assert.equal(N.acharContas(S, '2026-12-19'), false); assert.equal(N.resumo(S, '2026-12').recsVistos.size, 1);
  assert.equal(N.acharContas(S, '2027-04-01'), true); assert.equal(S.recorrentes.length, 0);
});
test('posso comprar: agora, melhor mês e conta aberta', () => {
  const l = ['2026-10', '2026-11'].flatMap(m => [tx('b', m + '-01', 3000, 'SALARIO', 'salario'), tx('b', m + '-09', -1000, 'MERCADO', 'mercado')]);
  l.push(tx('b', '2026-12-01', 2000, 'SALARIO', 'salario'), tx('b', '2026-12-09', -400, 'MERCADO', 'mercado'));
  const S = base({ tx: l, config: { renda: 3000 }, recorrentes: [{ id: 'a', nome: 'Aluguel', chave: 'ALUGUEL', valor: 1500, dia: 28, tipo: 'fixas' }], parcelamentos: [{ id: 'p', nome: 'Moto', valor: 400, total: 4, inicio: '2026-11', conta: '' }] });
  const p = N.podeGastar(S, '2026-12-19'); assert.equal(p.valor, 700); assert.equal(p.aindaEntra, 1000); assert.equal(p.garantido, -300);
  const s = N.simularCompra(S, '2026-12-19', { valor: 600, vezes: 3 }); assert.equal(s.dia.valor, 1000); // sobra: dez 100, jan 100, fev 100, mar 500
  assert.deepEqual(s.agora.meses.map(x => x.sobra), [100, 100, 100]); assert.equal(s.agora.nivel, 'nao'); assert.equal(s.agora.pior.com, -100); assert.equal(s.melhor.compra, '2027-03'); assert.equal(s.melhor.pior.com, 300); assert.deepEqual(s.acabam.map(x => x.nome), ['Moto']); assert.equal(s.aVista, '2027-03');
  assert.equal(N.simularCompra(S, '2026-12-19', { valor: 50, vezes: 1 }).agora.nivel, 'aperta'); assert.equal(N.simularCompra(base({ tx: [] }), '2026-12-19', { valor: 50, vezes: 1 }).semRenda, true);
  const w = N.resumoSemana({ ...S, config: { renda: 3000, teto: 2500 } }, '2026-12-13'); assert.equal(w.gasto, 400); assert.equal(w.top.id, 'mercado'); assert.equal(w.ate, '2026-12-19'); assert.equal(w.livre, 200);
});
test('contas dos últimos 3 meses: entram sozinhas, com dia e média, e somem ao pagar', () => {
  const l = []; const p = (d, v, ds, c) => l.push(tx('b', d, -v, ds, c));
  [['09', 24, 150], ['10', 22, 180], ['11', 24, 210]].forEach(([m, d, v]) => p(`2026-${m}-${d}`, v, 'ENEL SP', 'contas'));
  ['09', '10', '11'].forEach(m => { p(`2026-${m}-30`, 800, 'PREST EMPRESTIMO BANCO', 'emprestimo'); p(`2026-${m}-10`, 550, 'PREST EMPRESTIMO BANCO', 'emprestimo'); p(`2026-${m}-12`, 300, 'COLEGIO SOL', 'educacao'); p(`2026-${m}-03`, 60, 'IFOOD', 'delivery'); });
  p('2026-12-10', 550, 'PREST EMPRESTIMO BANCO', 'emprestimo'); p('2026-10-05', 90, 'DENTISTA', 'saude'); p('2026-11-05', 90, 'DENTISTA', 'saude');
  const S = base({ tx: l, recorrentes: [], naoRecorrentes: [], contas: [{ id: 'b', tipo: 'banco' }] }), H = '2026-12-20'; assert.equal(N.acharContas(S, H), true); assert.equal(N.acharContas(S, H), false);
  const v = () => N.aVencer(S, H).map(x => [x.nome, x.valor, x.data.slice(8)]);
  assert.deepEqual(v(), [['Colegio Sol', 300, '12'], ['Enel Sp', 180, '24'], ['Prest Emprestimo Banco', 800, '30']]); assert.equal(S.recorrentes.find(r => r.nome === 'Enel Sp').media, true);
  p('2026-12-19', 300, 'COLEGIO SOL', 'educacao'); p('2026-12-20', 199, 'ENEL SP', 'contas'); assert.deepEqual(v().map(x => x[1]), [800]);
  p('2027-01-02', 800, 'PREST EMPRESTIMO BANCO', 'emprestimo'); assert.ok(!N.aVencer(S, '2027-01-03').some(x => x.valor === 800 && x.mes === '2026-12')); assert.ok(N.aVencer(S, '2027-01-03').some(x => x.valor === 800 && x.data === '2027-01-30'), 'pago dia 2 é a conta de dezembro');
});
test('conta cadastrada com outro nome: some pelo valor ou ao apontar o pagamento', () => {
  const S = base({ contas: [{ id: 'b', tipo: 'banco' }], tx: [tx('b', '2026-12-18', -187.43, 'CONCESSIONARIA XYZ', 'contas')], baixas: {}, recorrentes: [{ id: 'r', nome: 'Luz', chave: 'LUZ', valor: 187.43, dia: 20, tipo: 'fixas' }, { id: 'i', nome: 'Internet', chave: 'INTERNET', valor: 100, dia: 15, tipo: 'fixas' }] }), H = '2026-12-20';
  assert.deepEqual(N.aVencer(S, H).map(x => x.nome), ['Internet']); const t = tx('b', '2026-12-15', -104.9, 'FIBRANET TELECOM', 'contas'); S.tx.push(t);
  const x = N.aVencer(S, H)[0]; assert.deepEqual(N.candidatos(S, x).map(y => y.id)[0], t.id); N.ligarPagamento(S, x, t); assert.equal(N.aVencer(S, H).length, 0);
  S.tx.push(tx('b', '2027-01-14', -104.9, 'FIBRANET TELECOM', 'contas')); assert.ok(!N.aVencer(S, '2027-01-20').some(y => y.nome === 'Internet'), 'aprendeu o nome');
});
test('nome que muda de um mês para o outro é a mesma assinatura, e a repetida antiga sai', () => {
  const C = [{ id: 'b', tipo: 'cartao', fecha: 1, vence: 8 }], H = '2026-12-20', ac = (d, v, n) => tx('b', d, -v, n, 'assinaturas');
  for (const [a, b] of [['SPOTIFY', 'DL *SPOTIFY P4A51'], ['DL *SPOTIFY P4A51', 'EBN*SPOTIFY AB'], ['Dl Spotify', 'Dl Spotify P4a51']]) {
    const S = base({ contas: C, tx: [ac('2026-11-08', 23.9, a), ac('2026-12-08', 23.9, b)], recorrentes: [{ id: '1', auto: true, tipo: 'assinaturas', nome: 'A', chave: N.chave(a), valor: 23.9, dia: 8, ult: '2026-11-08' }, { id: '2', auto: true, tipo: 'assinaturas', nome: 'Dl Spotify P4a51', chave: N.chave(b), valor: 23.9, dia: 8, ult: '2026-12-08' }], naoRecorrentes: [] });
    N.acharContas(S, H); assert.deepEqual(S.recorrentes.map(r => r.nome), ['Spotify'], a + ' / ' + b); assert.equal(N.aVencer(S, H).length, 0); assert.equal(N.acharContas(S, H), false);
  }
  const G = base({ contas: C, tx: [ac('2026-11-25', 9.99, 'GOOGLE GOOGLE ONE'), ac('2026-12-02', 9.99, 'PAYPAL GOOGLE GOOGLE')], recorrentes: [], naoRecorrentes: [] }); N.acharContas(G, H); assert.deepEqual(G.recorrentes.map(r => r.nome), ['Google One'], 'cobranças próximas são contas diferentes; a desconhecida não entra sozinha');
  const M = base({ contas: C, tx: [ac('2026-11-08', 23.9, 'SPOTIFY'), ac('2026-12-08', 23.9, 'SPOTIFY')], recorrentes: [{ id: 'm', tipo: 'assinaturas', nome: 'Spotify', chave: 'SPOTIFY', valor: 23.9, dia: 8 }, { id: '2', auto: true, tipo: 'assinaturas', nome: 'X', chave: 'DL SPOTIFY P A', valor: 23.9, dia: 8, ult: '2026-12-08' }], naoRecorrentes: [] }); N.acharContas(M, H); assert.deepEqual(M.recorrentes.map(r => r.id), ['m']);
});
test('parcela do cartão não fica como pendente depois do vencimento da fatura', () => {
  const p = (d, n, m) => tx('b', d, -29.9, `EC BECONFIDEN ${n}/12`, 'compras', { parcela: { n, total: 12 }, mesFatura: m }), S = base({ contas: [{ id: 'b', tipo: 'cartao', fecha: 1, vence: 8 }], tx: [p('2026-09-15', 8, '2026-10'), p('2026-10-15', 9, '2026-11')] });
  assert.equal(N.aVencer(S, '2026-12-05').length, 1); assert.equal(N.aVencer(S, '2026-12-20').length, 0); assert.equal(N.futuro(S, '2026-12-20')[0].parcelas, 29.9);
});
test('empresa conhecida entra sozinha; desconhecida espera a pessoa dizer se reconhece', () => {
  const l = []; const p = (d, v, ds, c) => l.push(tx('b', d, -v, ds, c));
  ['10', '11'].forEach(m => { p(`2026-${m}-21`, 25.9, 'NETFLIX.COM', 'assinaturas'); p(`2026-${m}-24`, 180, 'ENEL SP', 'contas'); p(`2026-${m}-06`, 6.5, 'EBN CAPCUT', 'assinaturas'); p(`2026-${m}-12`, 39.9, 'XPTO SERVICOS DIGITAIS', 'outros'); });
  const S = base({ tx: l, recorrentes: [{ id: 'v', auto: true, tipo: 'fixas', nome: 'Velha', chave: 'XPTO SERVICOS DIGITAIS', valor: 39.9, dia: 12, ult: '2026-11-12' }], naoRecorrentes: [] }), H = '2026-12-05';
  N.acharContas(S, H); assert.deepEqual(S.recorrentes.map(r => r.nome).sort(), ['Enel Sp', 'Netflix']);
  const sg = N.sugerirRecorrentes(S, H); assert.deepEqual(sg.map(x => x.nome).sort(), ['Ebn Capcut', 'Xpto Servicos Digitais']); assert.equal(sg[0].cobrancas.length, 2);
  S.naoRecorrentes.push('EBN CAPCUT'); assert.equal(N.sugerirRecorrentes(S, H).length, 1);
});
test('condomínio vai para Serviços', () => {
  const c = (d) => N.classificar(base({}), { desc: d, valor: -500 }, { id: 'b', tipo: 'banco' });
  assert.equal(c('PAGAMENTO CONDOMINIO EDIF SOL'), 'contas'); assert.equal(c('ALUGUEL APTO'), 'moradia'); assert.equal(N.categoria(base({}), 'contas').nome, 'Serviços');
});
