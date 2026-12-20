const test = require('node:test'), assert = require('node:assert/strict');
const L = require('../js/pdf.js');
// Páginas inventadas, com a mesma organização dos PDFs dos bancos. Cada linha é [y, [x, texto], ...].
const pag = (n, ...ls) => ({ n, w: 595, itens: ls.flatMap(([y, ...is]) => is.map(([x, t]) => ({ x, y, w: t.length * 4, t }))) });
const ver = (r) => r.lancamentos.map(l => `${l.data} ${l.valor} ${l.desc}${l.parcela ? ` [${l.parcela.n}/${l.parcela.total}]` : ''}`), H = '2026-12-19';

test('Nubank conta: sinal pelo bloco, nome quebrado e conferência', () => {
  const r = L.interpretar([pag(1, [800, [57, 'Nu Pagamentos S.A.']], [539, [58, '03 NOV 2026'], [120, 'Total de entradas'], [490, '+ 50,00']], [518, [120, 'Transferência recebida pelo Pix'], [262, 'ANA LIMA - •••.1'], [500, '50,00']],
    [480, [120, 'Total de saídas'], [490, '- 30,00']], [460, [120, 'Transferência enviada pelo Pix'], [262, 'JOSE DA'], [500, '30,00']], [450, [262, 'SILVA - •••.2']], [440, [262, 'Agência: 1']])], H);
  assert.deepEqual(ver(r), ['2026-11-03 50 Transferência recebida pelo Pix - ANA LIMA - •••.1', '2026-11-03 -30 Transferência enviada pelo Pix - JOSE DA SILVA - •••.2']); assert.equal(r.confere.ok, true); assert.equal(r.cartao, false);
});
test('Nubank fatura: ano pelo vencimento, pagamento não é gasto, nome em duas linhas', () => {
  const r = L.interpretar([pag(1, [782, [327, 'FATURA 05 JAN 2027']], [760, [50, 'Total a pagar'], [130, 'R$ 65,30']], [734, [50, 'TRANSAÇÕES'], [130, 'DE 28 NOV A 27 DEZ']], [665, [123, '28 DEZ'], [172, '•••• 1234'], [214, 'Loja - Parcela 4/9'], [501, 'R$ 43,13']],
    [600, [123, '05 DEZ'], [185, 'Pagamento em 05 DEZ'], [493, '−R$ 336,79']], [505, [185, 'LOJA COMPRIDA - Parcela']], [501, [123, '28 NOV'], [504, 'R$ 22,17']], [497, [185, '2/6']], [60, [50, 'Nu Pagamentos S.A.']])], H);
  assert.deepEqual(ver(r), ['2026-12-28 -43.13 Loja - Parcela 4/9', '2026-12-05 336.79 Pagamento recebido', '2026-11-28 -22.17 LOJA COMPRIDA - Parcela 2/6']); assert.equal(r.vence, '2027-01-05'); assert.equal(r.confere.ok, true);
});
test('Santander conta: data carregada, detalhe na linha de baixo e saldo conferido', () => {
  const r = L.interpretar([pag(1, [806, [503, 'novembro/2026']], [790, [34, 'Santander']], [674, [34, 'Movimentação']], [652, [34, 'Data'], [65, 'Descrição'], [298, 'Nº Documento'], [409, 'Movimento (R$)'], [508, 'Saldo (R$)']], [641, [65, 'SALDO EM 31/10'], [520, '100,00']],
    [631, [34, '05/11'], [65, 'PIX ENVIADO'], [433, '40,00-']], [622, [65, 'fulano de tal']], [603, [65, 'DEBITO VISA ELECTRON BRASIL'], [433, '20,00-'], [520, '40,00']], [594, [65, '04/11 PADARIA']]),
  pag(2, [762, [65, 'SALDO EM 30/11'], [520, '40,00']], [500, [34, '04/11'], [250, 'PADARIA'], [440, '20,00']])], H);
  assert.deepEqual(ver(r), ['2026-11-05 -40 PIX ENVIADO fulano de tal', '2026-11-05 -20 DEBITO VISA ELECTRON BRASIL 04/11 PADARIA']); assert.equal(r.confere.ok, true);
});
test('Santander fatura: duas colunas, parcela antiga, moeda estrangeira e IOF', () => {
  const r = L.interpretar([pag(1, [800, [34, 'Santander'], [300, 'Total a Pagar'], [400, 'Vencimento']], [788, [400, '05/02/2027']]), pag(2, [780, [34, 'Detalhamento da Fatura']], [728, [34, '05/01'], [62, 'PAGAMENTO DE FATURA'], [240, '-900,00']], [700, [34, '12/06'], [62, 'LOJA'], [210, '08/12'], [240, '1.234,56']],
    [728.5, [304, '2'], [312, '13/01'], [338, 'SHOP'], [400, '20,00 EURO'], [480, '120,00'], [540, '21,90']], [716, [312, 'IOF DESPESA NO EXTERIOR'], [490, '4,20']], [390, [34, '(+) Total Despesas/Débitos no Brasil'], [240, '1.238,76']], [380, [34, '(+) Total Despesas/Débitos no Exterior'], [240, '120,00']])], H);
  assert.deepEqual(ver(r), ['2027-01-05 900 Pagamento de fatura', '2026-06-12 -1234.56 LOJA [8/12]', '2027-01-13 -120 SHOP', '2027-01-13 -4.2 IOF despesa no exterior']); assert.equal(r.confere.ok, true);
});
test('outros bancos: leitura geral, sem saldo; e PDF sem texto', () => {
  const r = L.interpretar([pag(1, [800, [31, 'Banco X extrato de 01/11/2026 a 30/11/2026']], [553, [31, '14/11/2026'], [96, 'PIX RECEBIDO ANA'], [424, '250,00'], [500, '300,00']], [534, [31, '14/11'], [96, 'COMPRA LOJA'], [419, '50,00 D']], [516, [31, '14/11/2026'], [96, 'SALDO DO DIA'], [542, '0,00']])], H);
  assert.deepEqual(ver(r), ['2026-11-14 250 PIX RECEBIDO ANA', '2026-11-14 -50 COMPRA LOJA']); assert.equal(r.confere, null);
  assert.equal(L.interpretar([pag(1)], H).semTexto, true);
});
test('formatos soltos: data em linha própria, nome acima do valor, e retrato sem dados', () => {
  const p = [pag(1, [800, [31, 'Banco Y extrato da conta']], [700, [31, 'Sexta-feira, 14 de novembro de 2026']], [680, [60, 'Pix enviado']], [668, [60, 'Joana Prado']], [667.9, [500, 'R$ 50,00']], [640, [60, 'Compra Padaria']], [628, [500, '-R$ 12,30']], [600, [31, 'Saldo do dia'], [500, 'R$ 900,00']])];
  assert.deepEqual(ver(L.interpretar(p, H)), ['2026-11-14 50 Joana Prado', '2026-11-14 -12.3 Compra Padaria']);
  const r = L.retrato(p); assert.doesNotMatch(r, /Joana|Prado|Padaria|50,00|12,30/); assert.match(r, /Pix enviado/); assert.match(r, /R\$ 99,99/);
});
test('Caixa conta: colunas pelo cabeçalho, C e D no valor, saldo do dia fora', () => {
  const p = [pag(1, [780, [27, 'Extrato da conta']], [690, [336, 'SALDO ANTERIOR'], [530, 'R$ 0,69 C']], [630, [27, 'Data Mov.'], [124, 'Nr. Doc'], [164, 'Histórico/Complemento'], [336, 'Favorecido'], [416, 'CPF/CNPJ'], [479, 'Valor'], [530, 'Saldo']],
    [600, [27, '19/12/2026 - 14:11:21'], [124, '191411'], [164, 'PIX RECEBIDO'], [336, 'Loja Exemplo'], [416, '**109.452/0***'], [479, '515,00 C'], [530, '1.415,69 C']], [570, [27, 'Lançamentos']], [550, [27, '21/12/2026 - 00:00:00'], [124, '000000'], [164, 'SALDO DIA'], [479, '0,00 C'], [530, '1.415,69 C']],
    [520, [27, '17/12/2026 - 09:00:00'], [124, '170900'], [164, 'PIX ENVIADO'], [336, 'Ana'], [479, '99,31 D'], [530, '900,69 C']], [490, [27, '16/12/2026 - 09:00:00'], [124, '1'], [164, 'CRED SALARIO'], [479, '999,31 C'], [530, '1.000,00 C']])];
  const r = L.interpretar(p, H); assert.deepEqual(ver(r), ['2026-12-19 515 PIX RECEBIDO Loja Exemplo', '2026-12-17 -99.31 PIX ENVIADO Ana', '2026-12-16 999.31 CRED SALARIO']); assert.equal(r.banco, 'caixa'); assert.equal(r.confere.ok, true);
});
