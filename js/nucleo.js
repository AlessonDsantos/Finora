/* Regras do dinheiro. Não mexe na tela nem no banco de dados: só calcula.
   Convenção: valor positivo = entrou, negativo = saiu (vale para conta e cartão). */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Nucleo = fabrica();
})(this, function () {
  'use strict';

  // ---------- Categorias ----------
  // grupo: fixas | assinaturas | dia | entrada | neutro (não conta como gasto nem como renda)
  const CATEGORIAS = [
    { id: 'moradia', nome: 'Moradia', grupo: 'fixas' },
    { id: 'contas', nome: 'Serviços', grupo: 'fixas' },
    { id: 'emprestimo', nome: 'Empréstimos e financiamentos', grupo: 'fixas' },
    { id: 'seguros', nome: 'Seguros e impostos', grupo: 'fixas' },
    { id: 'assinaturas', nome: 'Assinaturas e streaming', grupo: 'assinaturas' },
    { id: 'mercado', nome: 'Mercado', grupo: 'dia' },
    { id: 'delivery', nome: 'Delivery', grupo: 'dia' },
    { id: 'restaurante', nome: 'Restaurantes e lanches', grupo: 'dia' },
    { id: 'transporte', nome: 'Transporte e combustível', grupo: 'dia' },
    { id: 'compras', nome: 'Compras', grupo: 'dia' },
    { id: 'saude', nome: 'Saúde e farmácia', grupo: 'dia' },
    { id: 'educacao', nome: 'Educação', grupo: 'dia' },
    { id: 'lazer', nome: 'Lazer e jogos', grupo: 'dia' },
    { id: 'pessoas', nome: 'Pix para pessoas', grupo: 'dia' },
    { id: 'doacoes', nome: 'Doações e presentes', grupo: 'dia' },
    { id: 'saque', nome: 'Saques', grupo: 'dia' },
    { id: 'tarifas', nome: 'Juros e tarifas', grupo: 'dia' },
    { id: 'outros', nome: 'Sem categoria', grupo: 'dia' },
    { id: 'salario', nome: 'Salário', grupo: 'entrada' },
    { id: 'entradas', nome: 'Outras entradas', grupo: 'entrada' },
    { id: 'estorno', nome: 'Estorno', grupo: 'dia' },
    { id: 'fatura', nome: 'Pagamento de fatura', grupo: 'neutro' },
    { id: 'transferencia', nome: 'Entre minhas contas', grupo: 'neutro' },
    { id: 'guardado', nome: 'Dinheiro guardado', grupo: 'neutro' }
  ];
  const GRUPOS = {
    fixas: 'Contas fixas', parcelas: 'Parcelas do cartão', assinaturas: 'Assinaturas', dia: 'Gastos do dia a dia'
  };
  // O que entra em cada categoria, em palavras de quem usa
  const ENTRA = {
    moradia: 'Aluguel, IPTU e imobiliária.',
    contas: 'Luz, água, gás, condomínio, internet, telefone e celular.',
    emprestimo: 'Empréstimos, financiamento de casa ou carro, consórcio, crediário e consignado.',
    seguros: 'Seguro do carro, da casa ou de vida, IPVA, licenciamento, DARF e DAS.',
    assinaturas: 'Netflix, Spotify, Amazon Prime, Google One, aplicativos e outros serviços cobrados todo mês.',
    mercado: 'Supermercado, atacado, açougue, hortifrúti e mercearia. Mercado Livre e Mercado Pago não entram.',
    delivery: 'iFood, Rappi, 99Food, Zé Delivery e outros pedidos para entregar.',
    restaurante: 'Restaurante, lanchonete, padaria, café, pizzaria, bar e sorveteria.',
    transporte: 'Uber, 99, gasolina, estacionamento, pedágio, metrô, ônibus e oficina.',
    compras: 'Compras online (Mercado Livre, Amazon, Shopee), roupas e calçados, beleza e barbearia, móveis, eletrônicos e outras lojas.',
    saude: 'Farmácia, consultas, exames, dentista, plano de saúde, psicólogo e ótica.',
    educacao: 'Escola, faculdade, cursos, transporte escolar, material escolar, papelaria e livros.',
    lazer: 'Cinema, shows, jogos, parques, viagens, hotéis e passagens.',
    pessoas: 'Pix e transferências para pessoas de fora da casa. Abra e escolha a categoria certa se souber no que foi.',
    doacoes: 'Dízimo, ofertas, doações e presentes.',
    saque: 'Dinheiro retirado no caixa. O app não sabe no que ele foi gasto.',
    tarifas: 'Juros, IOF, multas, anuidade e tarifas do banco.',
    outros: 'O que o app não reconheceu. Abra e escolha a categoria.',
    salario: 'Salário, aposentadoria e outros pagamentos do seu trabalho.',
    entradas: 'Pix recebidos, vendas e qualquer outro dinheiro que entrou.',
    estorno: 'Compras canceladas e valores devolvidos. Diminuem os gastos.',
    fatura: 'Pagamento da fatura do cartão. Não é gasto, porque as compras já foram contadas.',
    transferencia: 'Dinheiro entre as suas contas ou para alguém da casa. Não é gasto.',
    guardado: 'Poupança, caixinhas, investimentos e resgates. Não é gasto.'
  };
  const categoriasDe = (S) => CATEGORIAS.concat((S && S.categorias) || []);
  const categoria = (S, id) => categoriasDe(S).find(c => c.id === id) || CATEGORIAS.find(c => c.id === 'outros');

  // ---------- Utilidades ----------
  const arred = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const soma = (l, f) => arred(l.reduce((a, x) => a + (f ? f(x) : x), 0));
  const p2 = (n) => String(n).padStart(2, '0');
  const ehData = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3]));
    return d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3];
  };
  function somaMes(mes, n) {
    const [a, m] = mes.split('-').map(Number);
    const t = a * 12 + (m - 1) + n;
    return Math.floor(t / 12) + '-' + p2((t % 12) + 1);
  }
  function difMes(a, b) { // quantos meses de a até b
    const [x, y] = a.split('-').map(Number), [z, w] = b.split('-').map(Number);
    return (z * 12 + w) - (x * 12 + y);
  }
  const diasNoMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(a, m, 0).getDate(); };
  const difDias = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  const novoId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // "chave" do lançamento: o nome do estabelecimento sem datas, números e prefixos do banco
  const PREFIXO = /^(DEBITO|COMPRA)( (VISA|MASTERCARD|MASTER|MC|ELO|MAESTRO|ELECTRON|DEBITO|DEB|CREDITO|CARTAO|BRASIL|INTERNACIONAL|NO|DE|COM))+(?= [A-Z0-9])/;
  const chaves = new Map(); // a mesma descrição aparece muitas vezes: guarda o resultado
  function chave(desc) {
    const d = String(desc || ''); let k = chaves.get(d);
    if (k === undefined) { if (chaves.size > 20000) chaves.clear(); chaves.set(d, k = calcularChave(d)); }
    return k;
  }
  function calcularChave(desc) {
    return semAcento(desc).toUpperCase()
      .replace(/\bPARC(ELA)?\b\.?\s*\d{1,2}\s*(\/|DE)\s*\d{1,2}/g, ' ')
      .replace(/\b\d{1,2}\s*(\/|DE)\s*\d{1,2}(\s*\/\s*\d{2,4})?\b/g, ' ')
      .replace(/\s+/g, ' ').trim().replace(PREFIXO, '').trim()
      .replace(/^(COMPRA (NO|COM|DE) (DEBITO|CARTAO|CREDITO)|COMPRA CARTAO DEB\w*|DEBITO AUTOMATICO|DEB\.? AUTOM\.?|PAGAMENTO EFETUADO|PAGAMENTO DE BOLETO( OUTROS BANCOS)?|TRANSFERENCIA ENVIADA( PELO PIX)?|TRANSFERENCIA RECEBIDA( PELO PIX)?|PIX (ENVIADO|RECEBIDO|QR CODE \w*)|PG ?\*|PAG ?\*|MP ?\*|MERCPAGO ?\*|EC ?\*|DL ?\*|EBN ?\*|HTM ?\*|PAGSEGURO ?\*)\s*[-:*]*\s*/, '')
      .replace(/[^A-Z ]+/g, ' ').replace(/\b(AGENCIA|CONTA|IP|LTDA|S A|SA|ME|EIRELI|BR|BRA|COM)\b/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 42);
  }

  function numero(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    let s = String(v == null ? '' : v).replace(/\u2212/g, '-').trim();
    if (!/\d/.test(s)) return NaN;
    const neg = /^\(.*\)$/.test(s) || /-/.test(s) || /\d\s*D$/i.test(s);
    s = s.replace(/[^\d.,]/g, '');
    const v1 = s.lastIndexOf(','), v2 = s.lastIndexOf('.');
    if (v1 > -1 && v2 > -1) s = v1 > v2 ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (v1 > -1) s = s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (v2 > -1 && (s.split('.').length > 2 || /\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return neg ? -n : n;
  }
  function data(v, anoPadrao) {
    const s = String(v || '').trim();
    let m = /^(\d{4})[-/](\d{2})[-/](\d{2})/.exec(s), r = null;
    if (m) r = `${m[1]}-${m[2]}-${m[3]}`;
    else if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(s))) r = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${p2(m[2])}-${p2(m[1])}`;
    else if ((m = /^(\d{1,2})\/(\d{1,2})$/.exec(s))) r = `${anoPadrao || new Date().getFullYear()}-${p2(m[2])}-${p2(m[1])}`;
    return ehData(r) ? r : null;
  }

  // "Loja - Parcela 3/10", "LOJA PARC 03/10", "LOJA 03/10"
  function lerParcela(desc) {
    const s = semAcento(desc).toUpperCase();
    const m = /PARC(?:ELA)?\.?\s*(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})/.exec(s) || /\s\(?(\d{1,2})\/(\d{1,2})\)?\s*$/.exec(s);
    if (!m) return null;
    const n = +m[1], total = +m[2];
    return n >= 1 && total >= 2 && total <= 72 && n <= total ? { n, total } : null;
  }

  // ---------- Categorização ----------
  const STREAMINGS = /NETFLIX|SPOTIFY|DISNEY|HBO|\bMAX\b|PRIME VIDEO|AMAZON ?PRIME|YOUTUBE|GLOBOPLAY|GLOBO PLAY|PARAMOUNT|APPLE ?COM ?BILL|APPLE\.COM|ICLOUD|GOOGLE ONE|GOOGLE ?YOUTUBE|CRUNCHYROLL|DEEZER|TELECINE|OPENAI|CHATGPT|CLAUDE|ANTHROPIC|CANVA|ADOBE|MICROSOFT 365|XBOX|PLAYSTATION PLUS|GAME ?PASS|TWITCH|DROPBOX|GYMPASS|WELLHUB|SMART ?FIT|CLUBE|ASSINATURA/;
  const PALAVRAS = [
    ['fatura', /PAGAMENTO (DE |DA )?FATURA|PAGTO FATURA|PAG(TO)? CARTAO|PAGAMENTO CARTAO|PGTO FATURA|DEBITO FATURA|PAGAMENTO RECEBIDO|PAGAMENTO EFETUADO EM|PAGAMENTO ON ?LINE|DEB AUT(OM)? (DE )?FATURA|INCLUSAO DE PAGAMENTO|PAGAMENTO ANTECIPADO/],
    ['guardado', /APLICACAO|RESGATE|CAIXINHA|\bRDB\b|\bCDB\b|POUPANCA|TESOURO DIRETO|INVESTIMENTO|DINHEIRO (GUARDADO|RESGATADO)|CONTAMAX|COFRINHO/],
    ['estorno', /ESTORNO|DEVOLUCAO|REEMBOLSO|CANCELAMENTO DE COMPRA|CREDITO DE COMPRA/],
    ['tarifas', /\bJUROS|\bIOF\b|TARIFA|ANUIDADE|MULTA|ENCARGO|CESTA (DE )?SERV|MORA\b|PACOTE DE SERV/],
    ['assinaturas', STREAMINGS],
    ['delivery', /IFOOD|\bIFD\b|RAPPI|UBER ?EATS|ZE DELIVERY|AIQFOME|99 ?FOOD|KEETA|DELIVERY/],
    ['transporte', /\bUBER\b|\b99\b|99 ?APP|99 ?POP|99 ?TAXI|CABIFY|POSTO|SHELL|IPIRANGA|PETROBRAS|COMBUST|AUTO ?POSTO|ESTACIONA|ZONA AZUL|SEM PARAR|VELOE|CONECTCAR|METRO\b|BILHETE|SPTRANS|CPTM|PEDAGIO|OFICINA|AUTOPEC/],
    ['mercado', /MERCADO(?! ?(PAGO|LIVRE|\*))|SUPERM|ATACAD|ASSAI|CARREFOUR|EXTRA HIPER|PAO DE ACUCAR|HORTIFRUTI|SACOLAO|ACOUGUE|QUITANDA|MINUTO PA|OXXO|MERCEARIA|SONDA|TENDA AT|ROLDAO/],
    ['saude', /DROGA|FARMA|PAGUE MENOS|HOSPITAL|CLINICA|LABORATORIO|ODONTO|DENTISTA|UNIMED|AMIL\b|PSICO|OTICA|MEDIC/],
    ['contas', /CONDOMINIO|\bCOND(\.| )|\bCONTA DE (LUZ|AGUA|GAS|CELULAR|TELEFONE)|^(LUZ|AGUA|GAS|CELULAR)$|ENEL|SABESP|CPFL|LIGHT\b|CEMIG|COPEL|CELESC|COMGAS|ENERGIA|SANEAMENTO|VIVO\b|\bTIM\b|CLARO\b|\bOI\b|NET ?SERV|INTERNET|TELEFON|FIBRA/],
    ['moradia', /ALUGUEL|IMOBILIARIA|QUINTO ?ANDAR|IPTU/],
    ['emprestimo', /EMPRESTIMO|FINANCIAMENTO|CONSORCIO|CREDIARIO|PREST(ACAO)? (CASA|VEICULO)|CONSIGNADO/],
    ['seguros', /SEGURO|SEGURADORA|IPVA|LICENCIAMENTO|\bDARF\b|\bDAS\b|RECEITA FEDERAL|PORTO ?SEG/],
    ['educacao', /ESCOLA|PAPELARIA|KALUNGA|FACULDADE|UNIVERS|CURSO|UDEMY|ALURA|LIVRARIA|HOTMART|COLEGIO/],
    ['restaurante', /RESTAUR|LANCH|BURGER|MC ?DONALD|MCDONALD|ARCOS DOURADOS|BOB ?S\b|PIZZ|PADARIA|PANIF|CAFE|CAFETERIA|SUSHI|CHURRASC|BAR\b|SORVET|ACAI|SUBWAY|HABIB|CONFEITARIA|DOCERIA|ESFIHA|PASTEL/],
    ['lazer', /CINEMA|CINEMARK|INGRESSO|STEAM|PLAYSTATION|NINTENDO|CIPSOFT|TIBIA|EPIC GAMES|RIOT|SHOW\b|TEATRO|PARQUE|HOTEL|AIRBNB|BOOKING|DECOLAR|LATAM|GOL LINHAS|AZUL LINHAS/],
    ['compras', /AMAZON|MERCADO ?LIVRE|MERCADOLIVRE|SHOPEE|SHEIN|ALIEXPRESS|\bTEMU\b|MAGALU|MAGAZINE|CASAS BAHIA|AMERICANAS|RENNER|RIACHUELO|\bC ?& ?A\b|\bZARA\b|CENTAURO|NETSHOES|MARISA|HERING|PERNAMBUCANAS|CALCADO|SAPATARIA|BOTICARIO|SEPHORA|COSMETIC|BARBEARIA|BARBER|CABELEIREIR|SALAO DE BELEZA|MANICURE|KABUM|LEROY|HAVAN|PONTO FRIO|FAST ?SHOP|TELHANORTE|CAMICADO|TOK ?& ?STOK|\bMOVEIS\b|ELETRO|DAISO|LOJA/],
    ['doacoes', /DIZIMO|DOACAO|IGREJA|OFERTA/],
    ['saque', /SAQUE/]
  ];
  const DO_PLUGGY = [
    [/credit card payment/i, 'fatura'], [/same person transfer/i, 'transferencia'], [/salary|retirement/i, 'salario'],
    [/invest|fixed income|mutual fund/i, 'guardado'], [/food delivery/i, 'delivery'], [/eating out|restaurant/i, 'restaurante'],
    [/groceries/i, 'mercado'], [/video streaming|music streaming|digital services/i, 'assinaturas'],
    [/gas station|taxi|transport|parking|toll|vehicle|automotive/i, 'transporte'], [/pharmacy|health|dentist|hospital|wellness/i, 'saude'],
    [/rent|housing/i, 'moradia'], [/electricity|water|utilities|telecom|internet|mobile/i, 'contas'],
    [/loan|financing/i, 'emprestimo'], [/insurance|tax(es)?$/i, 'seguros'], [/education|school|university|bookstore/i, 'educacao'],
    [/interest|bank fees|account fees|credit card fees/i, 'tarifas'], [/donation/i, 'doacoes'], [/cash|atm/i, 'saque'],
    [/shopping|clothing|electronics|houseware|online/i, 'compras'], [/leisure|travel|hotel|gaming|ticket|entertainment/i, 'lazer']
  ];

  // Mercado Livre, Mercado Pago e Mercado Bitcoin não são supermercado, nem quando o banco corta o nome
  const LIVRE = /\bMERCADO[ *]*L(I(V(RE?)?)?)?(?![A-Z])|MERCADO[ *]*LIVRE|\bMELI\b/, PAGO = /\bMERCADO[ *]*P(A(GO?)?)?(?![A-Z])|MERCADO[ *]*PAGO|\bMERC ?PAGO|MERCADO[ *]*BITCOIN/g;
  // O nome de uma pessoa da casa no extrato: inteiro, cortado pelo banco no fim ("GONZALES CANA") ou com o meio abreviado ("ALESSON D SANTOS")
  const grande = (s) => semAcento(s || '').toUpperCase().replace(/\s+/g, ' ').trim();
  function casaNome(k, n) {
    const p = n.split(' '); if (p.length < 2) return false;
    if (k.includes(n)) return true;
    if (p.length < 3) return false;
    const meio = p.slice(1, -1).map(x => `(?: ${x[0].replace(/\W/g, '')})?`).join('');
    const m = new RegExp(`\\b${p[0].replace(/\W/g, '')}(${meio}) ${p[p.length - 1].replace(/\W/g, '')}\\b`).exec(k); if (m && m[1]) return true;
    const ini = p[0] + ' ' + p[1];
    for (let i = k.indexOf(ini); i >= 0; i = k.indexOf(ini, i + 1)) {
      let j = 0; while (j < n.length && k[i + j] === n[j]) j++;
      const trecho = n.slice(0, j).trimEnd(), resto = k.slice(i + trecho.length);
      if (trecho.length > ini.length && !/^[A-Z]/.test(resto) && !/^ [A-Z]{2}/.test(resto)) return true; // se continua com outro sobrenome, é outra pessoa
    }
    return false;
  }
  const nomesSoltos = (S) => grande(S.config && S.config.nome).split(/[,;]/).map(n => n.trim()).filter(Boolean);
  function nomesDaPessoa(S, t) { // o nome dela, os que ela confirmou em um Pix e o nome completo escrito em Ajustes
    const eu = grande(t.nome), l = eu.split(' ').filter(x => x.length > 2);
    return [eu, ...(t.nomes || []).map(grande), ...nomesSoltos(S).filter(n => l.length && l.every(x => n.split(' ').includes(x)) && (l.length > 1 || (S.titulares || []).filter(o => n.split(' ').includes(grande(o.nome).split(' ')[0])).length === 1))];
  }
  function classificar(S, tx, conta) {
    const k = semAcento(tx.desc).toUpperCase(), ch = chave(tx.desc);
    const cartao = conta && conta.tipo === 'cartao';
    const regra = (S.regras || []).filter(r => { const k = r.chave && chave(r.chave); return k && (ch === k || (k.length >= 4 && ch.includes(k))); })
      .sort((a, b) => b.chave.length - a.chave.length)[0];
    if (regra) return regra.categoria;
    const nomes = nomesSoltos(S).concat((S.titulares || []).flatMap(t => [grande(t.nome), ...(t.nomes || []).map(grande)]));
    if (!cartao && nomes.some(n => casaNome(k, n))) return 'transferencia';
    if (tx.catBanco) {
      const c = DO_PLUGGY.find(x => x[0].test(tx.catBanco));
      if (c && ['fatura', 'transferencia', 'salario'].includes(c[1]) && !(cartao && c[1] !== 'fatura')) return c[1];
    }
    const semPago = k.replace(PAGO, ' '), naoFeira = LIVRE.test(k) || (semPago !== k && !/MERCAD|SUPERM|ATACAD|ACOUGUE|HORTIFRUTI/.test(semPago));
    for (const [id, re] of PALAVRAS) {
      if (id === 'mercado' ? naoFeira || !re.test(semPago) : !(re.test(k) || (id === 'compras' && LIVRE.test(k)))) continue;
      if (tx.valor > 0 && !['fatura', 'guardado', 'estorno'].includes(id)) continue;
      if (id === 'fatura' && /PAGAMENTO RECEBIDO|INCLUSAO|ANTECIPADO/.test(k) && !cartao) continue;
      if (id === 'fatura' && cartao && tx.valor < 0) continue;
      return id;
    }
    if (tx.valor > 0) {
      if (cartao) return 'estorno';
      return /SALARIO|FOLHA|PROVENTO|REMUNERACAO|PAGTO SAL|CREDITO DE SAL/.test(k) ? 'salario' : 'entradas';
    }
    if (tx.catBanco) { const c = DO_PLUGGY.find(x => x[0].test(tx.catBanco)); if (c && !(c[1] === 'mercado' && naoFeira)) return c[1]; }
    if (!cartao && /\bPIX\b|TRANSFERENCIA|\bTED\b|\bDOC\b/.test(k)) return 'pessoas';
    return 'outros';
  }

  // Saiu de uma conta minha e entrou em outra no mesmo valor, em até 1 dia: não é gasto nem renda.
  function marcarTransferencias(S) {
    const mudou = [], re = /PIX|TRANSF|\bTED\b|\bDOC\b/;
    const ct = new Map(S.contas.map(c => [c.id, c]));
    const cand = S.tx.filter(t => !t.catManual && !t.ignorar && (ct.get(t.conta) || {}).tipo === 'banco' && ['pessoas', 'entradas'].includes(t.categoria) && re.test(semAcento(t.desc).toUpperCase()));
    const ent = cand.filter(t => t.valor > 0), usados = new Set();
    for (const s of cand.filter(t => t.valor < 0)) {
      const par = ent.find(e => !usados.has(e) && e.conta !== s.conta && Math.abs(e.valor + s.valor) < 0.005 && difDias(e.data, s.data) <= 1);
      if (par) { usados.add(par); s.categoria = par.categoria = 'transferencia'; mudou.push(s, par); }
    }
    return mudou;
  }

  // ---------- Cartão: em qual fatura cai ----------
  function mesDaFatura(dia, conta) {
    const f = conta && +conta.fecha, v = conta && +conta.vence;
    const mes = dia.slice(0, 7);
    if (!v) return somaMes(mes, 1);
    const fecha = f || ((v - 7 + 30) % 30 || 30);
    let m = +dia.slice(8) >= fecha ? somaMes(mes, 1) : mes; // mês do fechamento
    return v > fecha ? m : somaMes(m, 1);
  }

  // ---------- Leitura de arquivos ----------
  function textoDe(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u).replace(/^\uFEFF/, ''); }
    catch (e) { return new TextDecoder('windows-1252').decode(u); }
  }
  const desHtml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

  function lerOFX(txt) {
    const tag = (b, t) => { const m = new RegExp('<' + t + '>([^<\\r\\n]*)', 'i').exec(b); return m ? desHtml(m[1]).trim() : ''; };
    const blocos = txt.split(/<STMTTRN>/i).slice(1).map(b => b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]);
    const lanc = [];
    for (const b of blocos) {
      const d = /^(\d{4})(\d{2})(\d{2})/.exec(tag(b, 'DTPOSTED'));
      const valor = numero(tag(b, 'TRNAMT'));
      if (!d || !isFinite(valor) || valor === 0) continue;
      const dt = `${d[1]}-${d[2]}-${d[3]}`;
      if (!ehData(dt)) continue;
      const memo = tag(b, 'MEMO'), nome = tag(b, 'NAME');
      const desc = memo && nome && !memo.includes(nome) && !nome.includes(memo) ? nome + ' ' + memo : (memo.length >= nome.length ? memo : nome);
      lanc.push({ data: dt, valor: arred(valor), desc: desc || 'Sem descrição', extId: tag(b, 'FITID') || null });
    }
    const ids = lanc.map(l => l.extId); // alguns bancos repetem o código: nesse caso ele não serve
    if (new Set(ids).size !== ids.length) lanc.forEach(l => { l.extId = null; });
    return { formato: 'ofx', cartao: /<CREDITCARDMSGSRSV1>|<CCSTMTRS>/i.test(txt), lancamentos: lanc };
  }

  function linhasCSV(txt) {
    const amostra = txt.split(/\r?\n/).slice(0, 25).join('\n');
    const sep = [';', '\t', ','].map(s => [s, amostra.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const out = []; let lin = [], cel = '', asp = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (asp) { if (c === '"') { if (txt[i + 1] === '"') { cel += '"'; i++; } else asp = false; } else cel += c; }
      else if (c === '"') asp = true;
      else if (c === sep) { lin.push(cel.trim()); cel = ''; }
      else if (c === '\n') { lin.push(cel.trim()); out.push(lin); lin = []; cel = ''; }
      else if (c !== '\r') cel += c;
    }
    if (cel || lin.length) { lin.push(cel.trim()); out.push(lin); }
    return out.filter(l => l.some(x => x !== ''));
  }
  function lerCSV(txt, mapa) {
    const linhas = linhasCSV(txt);
    const n = (s) => semAcento(s).toLowerCase();
    let cab = -1, col = mapa || null;
    if (!col) {
      const ache = (l, re, nao) => l.findIndex(x => re.test(n(x)) && !(nao && nao.test(n(x))));
      cab = linhas.slice(0, 25).findIndex(l => ache(l, /^(data|date|dt)\b/) > -1 && ache(l, /valor|amount|credito|debito|quantia/) > -1);
      if (cab > -1) {
        const l = linhas[cab];
        const iData = ache(l, /^(data|date|dt)\b/);
        col = {
          data: iData, valor: ache(l, /valor|amount|quantia/),
          cred: ache(l, /credito|entrada/), deb: ache(l, /debito|saida/),
          desc: ache(l, /descri|title|titulo|estabelecimento|historico|lancamento|memo/, /data/), id: ache(l, /identificador|^id$/),
          parc: ache(l, /parcela/), cat: ache(l, /^categor/)
        };
      }
    } else cab = col.cab == null ? -1 : col.cab;
    if (!col) return { formato: 'csv', precisaMapa: true, linhas, lancamentos: [] };
    const lanc = []; let puladas = 0;
    for (const l of linhas.slice(cab + 1)) {
      const dt = data(l[col.data]);
      let v = col.valor > -1 ? numero(l[col.valor]) : NaN;
      if (!isFinite(v)) {
        const c = col.cred > -1 ? Math.abs(numero(l[col.cred])) : NaN, d = col.deb > -1 ? Math.abs(numero(l[col.deb])) : NaN;
        v = (isFinite(c) ? c : 0) - (isFinite(d) ? d : 0);
      }
      const desc = (l[col.desc] || '').replace(/\s+/g, ' ').trim();
      if (!dt || !v || /^saldo\b/i.test(desc)) { puladas++; continue; }
      const t = { data: dt, valor: arred(v), desc: desc || 'Sem descrição', extId: (col.id > -1 && l[col.id]) || null };
      if (col.parc > -1) { const p = lerParcela(' PARC ' + l[col.parc]); if (p) t.parcela = p; }
      lanc.push(t);
    }
    return { formato: 'csv', cartao: cab > -1 && col.valor > -1 && linhas[cab].length <= 4 && /title/i.test(linhas[cab].join()), lancamentos: lanc, puladas, linhas };
  }
  // Em fatura, a maioria é compra. Se a maioria veio positiva, o banco usa o sinal ao contrário.
  function faturaInvertida(lanc) { return lanc.filter(l => l.valor > 0).length > lanc.length / 2; }

  function prepararImportacao(S, lanc, conta, op) {
    op = op || {};
    return lanc.map(l => {
      const t = {
        id: novoId(), conta: conta.id, data: l.data, desc: l.desc, valor: op.inverter ? -l.valor : l.valor,
        origem: op.origem || 'ofx', extId: l.extId || null
      };
      if (conta.tipo === 'cartao') {
        const p = l.parcela || lerParcela(l.desc);
        if (p && t.valor < 0) t.parcela = p;
        t.mesFatura = op.mesFatura || mesDaFatura(t.data, conta);
      }
      t.categoria = classificar(S, t, conta);
      return t;
    });
  }

  // ---------- Conciliação: nada entra duas vezes ----------
  function conciliar(existentes, chegando) {
    const usados = new Set(), novos = [], atualizados = [], repetidos = [], resto = [];
    const porExt = new Map(existentes.filter(e => e.extId).map(e => [e.extId, e]));
    const juntar = (e, n) => {
      usados.add(e.id);
      const antes = JSON.stringify(e);
      const daConexao = n.origem === 'pluggy';
      if (daConexao || e.origem === 'manual') {
        e.extId = n.extId; e.origem = n.origem; e.valor = n.valor; e.data = n.data;
        if (n.mesFatura) e.mesFatura = n.mesFatura;
        if (n.parcela) e.parcela = n.parcela;
        if (n.pendente) e.pendente = true; else delete e.pendente;
      }
      (JSON.stringify(e) !== antes ? atualizados : repetidos).push(e);
    };
    for (const n of chegando) {
      const e = n.extId && porExt.get(n.extId);
      if (e && !usados.has(e.id) && e.conta === n.conta) juntar(e, n); else resto.push(n);
    }
    const porValor = new Map();
    for (const e of existentes) { const k = e.conta + '|' + e.valor.toFixed(2); (porValor.get(k) || porValor.set(k, []).get(k)).push(e); }
    for (const n of resto) {
      const pn = n.parcela ? n.parcela.n + '/' + n.parcela.total : '';
      const c = (porValor.get(n.conta + '|' + n.valor.toFixed(2)) || []).filter(e => {
        if (usados.has(e.id)) return false;
        const pe = e.parcela ? e.parcela.n + '/' + e.parcela.total : '';
        if (pn && pe && pn !== pe) return false;
        if (e.origem === n.origem) return e.data === n.data && chave(e.desc) === chave(n.desc);
        if (pn && pn === pe && chave(e.desc) === chave(n.desc)) return true;
        return difDias(e.data, n.data) <= 2;
      }).sort((a, b) => (chave(b.desc) === chave(n.desc)) - (chave(a.desc) === chave(n.desc)) || difDias(a.data, n.data) - difDias(b.data, n.data))[0];
      if (c) juntar(c, n); else novos.push(n);
    }
    return { novos, atualizados, repetidos, usados };
  }

  // ---------- Contas do mês ----------
  function indice(S) { return { ct: new Map(S.contas.map(c => [c.id, c])), cats: new Map(categoriasDe(S).map(c => [c.id, c])) }; }
  function mesDe(S, t, ix) {
    const c = (ix || indice(S)).ct.get(t.conta);
    if (!c || c.tipo !== 'cartao') return t.data.slice(0, 7);
    if (t.parcela && t.parcela.total > 1) return t.mesFatura || t.data.slice(0, 7);
    return (S.config && S.config.modoCartao) === 'fatura' ? (t.mesFatura || t.data.slice(0, 7)) : t.data.slice(0, 7);
  }
  // ---------- Pessoas ----------
  const primeiroNome = (t) => titulo(String((t && t.nome) || '').trim().split(/\s+/)[0] || 'Titular');
  function donoDaConta(S, id) {
    const c = S.contas.find(x => x.id === id); if (!c) return null;
    if (c.titular) return c.titular;
    const con = (S.conexoes || []).find(x => Object.values(x.mapa || {}).includes(id));
    return (con && typeof con.titular === 'string' && con.titular) || null;
  }
  // A mesma casa vista por uma pessoa só: contas, lançamentos e compromissos dela.
  // "entre" guarda o que ela trocou com outra pessoa da casa: não é gasto nem renda, mas muda o que sobra para ela.
  function visao(S, pid) {
    const eu = (S.titulares || []).find(t => t.id === pid); if (!eu) return S;
    const dono = new Map(S.contas.map(c => [c.id, donoDaConta(S, c.id)]));
    const V = { ...S, todasTx: S.tx, pessoa: pid, contas: S.contas.filter(c => dono.get(c.id) === pid), tx: S.tx.filter(t => dono.get(t.conta) === pid), limites: {}, config: { ...S.config, renda: +eu.renda || 0 }, entre: new Map() };
    const transf = S.tx.filter(t => t.categoria === 'transferencia' && !t.ignorar), usados = new Set(), minhas = transf.filter(t => dono.get(t.conta) === pid);
    const parDe = (t, serve) => transf.find(x => x !== t && !usados.has(x) && x.conta !== t.conta && serve(dono.get(x.conta)) && Math.abs(x.valor + t.valor) < 0.005 && difDias(x.data, t.data) <= 1);
    const outros = S.titulares.filter(p => p.id !== pid).map(p => ({ id: p.id, nomes: nomesDaPessoa(S, p) }));
    const citado = (t) => { const k = semAcento(t.desc).toUpperCase(), p = outros.find(p => p.nomes.some(n => casaNome(k, n))); return p && p.id; };
    const faltam = [];
    for (const t of minhas) { // primeiro, entre as contas da própria pessoa
      if (usados.has(t)) continue;
      const par = !citado(t) && parDe(t, d => d === pid);
      if (par) usados.add(t).add(par); else faltam.push(t);
    }
    for (const t of faltam) {
      if (usados.has(t)) continue;
      const nome = citado(t), par = parDe(t, d => d && d !== pid && (!nome || d === nome));
      if (par) usados.add(par);
      const com = nome || (par && dono.get(par.conta)); if (com) V.entre.set(t.id, com);
    }
    V.recorrentes = (S.recorrentes || []).filter(r => r.titular ? r.titular === pid : V.tx.some(t => recorrenteDe({ ...V, recorrentes: [r] }, t)));
    V.compromissos = (S.compromissos || []).filter(c => !c.titular || c.titular === pid);
    V.parcelamentos = (S.parcelamentos || []).filter(p => (p.titular || dono.get(p.conta)) === pid);
    return V;
  }

  function recorrenteDe(S, t) {
    if (t.valor >= 0 || (t.parcela && t.parcela.total > 1)) return null;
    const marcado = t.rec && (S.recorrentes || []).find(r => r.id === t.rec); if (marcado) return marcado;
    const ch = chave(t.desc);
    return (S.recorrentes || []).find(r => {
      if (r.titular && donoDaConta(S, t.conta) !== r.titular) return false;
      const k = chave(r.chave || r.nome);
      return k && (ch === k || (k.length >= 4 && ch.includes(k))) && (!r.porValor || Math.abs(-t.valor - r.valor) <= r.valor * 0.05); // dois empréstimos com o mesmo nome: separa pelo valor
    }) || null;
  }
  // Classifica cada lançamento: entrou, gasto (com grupo), guardado ou neutro
  function papel(S, t, ix) {
    if (t.ignorar) return { tipo: 'neutro' };
    const conta = ix.ct.get(t.conta), cat = ix.cats.get(t.categoria) || ix.cats.get('outros');
    if (cat.id === 'guardado') return { tipo: 'guardado' };
    if (cat.id === 'transferencia') return S.entre && S.entre.has(t.id) ? { tipo: 'entre', com: S.entre.get(t.id) } : { tipo: 'neutro' };
    if (cat.id === 'fatura') {
      if ((conta && conta.tipo === 'cartao') || temDetalheCartao(S, t, ix)) return { tipo: 'neutro' };
      return { tipo: 'gasto', grupo: 'dia', semDetalhe: true };
    }
    const cartao = conta && conta.tipo === 'cartao';
    if (t.valor > 0 && !cartao && cat.id !== 'estorno') return { tipo: 'entrou' };
    if (t.parcela && t.parcela.total > 1) return { tipo: 'gasto', grupo: 'parcelas' };
    const r = recorrenteDe(S, t);
    if (r) return { tipo: 'gasto', grupo: r.tipo, rec: r };
    return { tipo: 'gasto', grupo: GRUPOS[cat.grupo] ? cat.grupo : 'dia' };
  }
  // Se não há compras de cartão por perto, o pagamento da fatura é o único sinal do gasto e precisa contar.
  function temDetalheCartao(S, t, ix) {
    if (!ix.mesesCartao) {
      ix.mesesCartao = new Set();
      for (const x of S.tx) { const c = ix.ct.get(x.conta); if (c && c.tipo === 'cartao' && x.valor < 0) ix.mesesCartao.add(x.data.slice(0, 7)); }
    }
    const m = t.data.slice(0, 7);
    return ix.mesesCartao.has(m) || ix.mesesCartao.has(somaMes(m, -1));
  }

  function resumo(S, mes, ate) {
    const ix = indice(S);
    const r = { mes, entrou: 0, guardado: 0, grupos: { fixas: 0, parcelas: 0, assinaturas: 0, dia: 0 }, categorias: {}, lancamentos: [], recsVistos: new Set(), semDetalhe: 0, entre: {} };
    for (const t of S.tx) {
      if (mesDe(S, t, ix) !== mes) continue;
      r.lancamentos.push(t);
      if (ate && t.data.slice(0, 7) === mes && +t.data.slice(8) > ate) continue;
      const p = papel(S, t, ix);
      if (p.tipo === 'entrou') r.entrou += t.valor;
      else if (p.tipo === 'guardado') r.guardado -= t.valor;
      else if (p.tipo === 'entre') r.entre[p.com] = arred((r.entre[p.com] || 0) + t.valor);
      else if (p.tipo === 'gasto') {
        r.grupos[p.grupo] -= t.valor;
        r.categorias[t.categoria] = arred((r.categorias[t.categoria] || 0) - t.valor);
        if (p.rec && (!t.recMes || t.recMes === mes)) r.recsVistos.add(p.rec.id);
        if (p.semDetalhe) r.semDetalhe -= t.valor;
      }
    }
    for (const g in r.grupos) r.grupos[g] = arred(r.grupos[g]);
    r.entrou = arred(r.entrou); r.guardado = arred(r.guardado); r.semDetalhe = arred(r.semDetalhe);
    r.saiu = soma(Object.values(r.grupos));
    r.recebido = soma(Object.values(r.entre).filter(v => v > 0)); r.enviado = -soma(Object.values(r.entre).filter(v => v < 0));
    r.resultado = arred(r.entrou + r.recebido - r.saiu - r.enviado);
    return r;
  }

  // ---------- Parcelas ----------
  function parcelamentos(S, hoje) {
    const ix = indice(S), grupos = [], mesHoje = hoje.slice(0, 7);
    const txs = S.tx.filter(t => t.parcela && t.parcela.total > 1 && t.valor < 0 && !t.ignorar && !t.parc)
      .sort((a, b) => a.parcela.n - b.parcela.n || a.data.localeCompare(b.data));
    for (const t of txs) {
      const inicio = somaMes(mesDe(S, t, ix), 1 - t.parcela.n), v = -t.valor, k = chave(t.desc);
      const g = grupos.find(g => g.conta === t.conta && g.total === t.parcela.total && g.chave === k &&
        Math.abs(g.valor - v) <= Math.max(0.1, v * 0.02) && Math.abs(difMes(g.inicio, inicio)) <= 1 && !g.vistas.has(t.parcela.n));
      if (g) { g.vistas.add(t.parcela.n); g.meses.add(mesDe(S, t, ix)); g.valor = v; g.inicio = inicio; }
      else grupos.push({ id: 'g' + t.id, nome: nomeLimpo(t), chave: k, conta: t.conta, total: t.parcela.total, valor: v, inicio, vistas: new Set([t.parcela.n]), meses: new Set([mesDe(S, t, ix)]), auto: true });
    }
    for (const p of S.parcelamentos || []) {
      const jaTem = grupos.some(g => g.auto && g.total === p.total && Math.abs(g.valor - p.valor) <= Math.max(0.1, p.valor * 0.02) && Math.abs(difMes(g.inicio, p.inicio)) <= 1);
      if (!jaTem) grupos.push({ id: p.id, nome: p.nome, conta: p.conta, total: p.total, valor: p.valor, inicio: p.inicio, vistas: new Set(), meses: new Set((S.todasTx || S.tx).filter(t => t.parc === p.id && !t.ignorar).map(t => somaMes(p.inicio, t.parcela.n - 1))), auto: false, dia: p.dia, perguntar: p.perguntar, criado: p.criado });
    }
    return grupos.map(g => {
      const fim = somaMes(g.inicio, g.total - 1);
      const atual = Math.min(g.total, Math.max(0, difMes(g.inicio, mesHoje) + 1)); // parcela deste mês
      const faltamDepois = Math.max(0, g.total - atual);
      return { ...g, fim, atual, faltam: faltamDepois, restante: arred(faltamDepois * g.valor), encerrado: fim < mesHoje };
    }).sort((a, b) => a.fim.localeCompare(b.fim) || b.valor - a.valor);
  }
  const parcelasNoMes = (lista, mes) => lista.filter(g => g.inicio <= mes && g.fim >= mes);

  function nomeLimpo(t) {
    if (t.nome) return t.nome;
    const pix = /^transfer[eê]ncia (enviada|recebida)(?: pelo pix)?\s*-\s*([^-•]+)/i.exec(t.desc) || /^pix (enviado|recebido)(?: para| de)?\s*[-:]?\s+([^\d•-]{4,})/i.exec(t.desc);
    if (pix) return (/^env/i.test(pix[1]) ? 'Pix para ' : 'Pix de ') + titulo(pix[2].trim());
    // "DEBITO VISA ELECTRON BRASIL 06/12 PADARIA" vira "PADARIA"
    const limpo = t.desc.replace(/^\s*(d[eé]bito|compra)((\s+|\s*-\s*)(visa|mastercard|master|mc|elo|maestro|electron|d[eé]bito|deb|cr[eé]dito|cart[aã]o|brasil|internacional|no|de|com)\b)+[\s:-]*/i, '').replace(/^\d{1,2}\/\d{1,2}(\/\d{2,4})?\s+/, '').replace(/\s+/g, ' ').trim() || t.desc;
    return limpo.replace(/\s*\*+\s*/g, ' ').replace(/\s*[-–]?\s*\(?\bparc(ela)?\b\.?\s*\d{1,2}\s*(\/|de)\s*\d{1,2}\)?/ig, '').replace(/\s+\d{1,2}\/\d{1,2}\s*$/, '').trim() || t.desc;
  }

  // ---------- Recorrentes ----------
  // Compra repetida nestas categorias é hábito, não conta fixa
  const HABITO = ['mercado', 'delivery', 'restaurante', 'transporte', 'compras', 'saque', 'tarifas', 'estorno'];
  function sugerirRecorrentes(S, hoje) {
    const ix = indice(S), mapa = new Map(), mesHoje = hoje.slice(0, 7);
    for (const t of S.tx) {
      if (t.valor >= 0 || t.ignorar || (t.parcela && t.parcela.total > 1) || t.data > hoje) continue;
      const cat = ix.cats.get(t.categoria); if (cat && (cat.grupo === 'neutro' || HABITO.includes(cat.id))) continue;
      const k = chave(t.desc); if (k.length < 3) continue;
      const d = donoDaConta(S, t.conta) || '', g = d + '|' + k;
      (mapa.get(g) || mapa.set(g, { k, d, l: [] }).get(g)).l.push(t);
    }
    const out = [];
    for (const { k, d, l } of mapa.values()) {
      if ((S.naoRecorrentes || []).some(n => chave(n) === k) || recorrenteDe(S, l[0])) continue;
      const meses = new Set(l.map(t => t.data.slice(0, 7)));
      const conhecido = STREAMINGS.test(k) || l.some(t => t.categoria === 'assinaturas'); if (conhecida(k)) continue; // essas entram sozinhas
      const cat = ix.cats.get(l[l.length - 1].categoria) || {};
      const fixa = cat.grupo === 'fixas';
      if (meses.size < 2 || l.length / meses.size > 1.25) continue;
      l.sort((a, b) => a.data.localeCompare(b.data));
      const ult = l[l.length - 1];
      if (difMes(ult.data.slice(0, 7), mesHoje) > 1) continue;
      const vs = l.slice(-4).map(t => -t.valor), med = soma(vs) / vs.length;
      if (vs.some(v => Math.abs(v - med) > med * (fixa ? 0.6 : 0.15))) continue;
      const dias = l.slice(-4).map(t => +t.data.slice(8)), alcance = Math.max(...dias) - Math.min(...dias);
      if (Math.min(alcance, 30 - alcance) > 6) continue;
      out.push({ chave: k, titular: d || undefined, nome: titulo(nomeLimpo(ult)), valor: arred(-ult.valor), dia: +ult.data.slice(8), tipo: fixa || !conhecido && !['assinaturas', 'lazer'].includes(ult.categoria) ? 'fixas' : 'assinaturas', categoria: ult.categoria, vezes: meses.size, cobrancas: l.slice(-6).map(t => ({ data: t.data, valor: -t.valor, desc: t.desc, conta: t.conta })) });
    }
    return out.sort((a, b) => b.valor - a.valor);
  }
  const titulo = (s) => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()) : s;

  function aumentos(S) {
    return (S.recorrentes || []).filter(r => r.tipo === 'assinaturas').map(r => {
      const l = S.tx.filter(t => { const x = recorrenteDe(S, t); return x && x.id === r.id; }).sort((a, b) => a.data.localeCompare(b.data));
      if (l.length < 2) return null;
      const de = -l[l.length - 2].valor, para = -l[l.length - 1].valor;
      return para > de * 1.03 ? { rec: r, de, para, data: l[l.length - 1].data } : null;
    }).filter(Boolean);
  }

  // ---------- Previsões ----------
  function rendaPrevista(S, mes) {
    if (!S.pessoa && (S.titulares || []).some(t => +t.renda > 0)) return soma(S.titulares, t => rendaPrevista(visao(S, t.id), mes)); // a casa soma a renda de cada um
    if (S.config && +S.config.renda > 0) return +S.config.renda;
    const v = [1, 2, 3].map(i => resumo(S, somaMes(mes, -i)).entrou).filter(x => x > 0);
    return v.length ? arred(soma(v) / v.length) : 0;
  }
  // Do que cada parte do mês é feita, do maior para o menor
  function composicao(S, mes) {
    const ix = indice(S), out = { entrou: [], fixas: [], parcelas: [], assinaturas: [], dia: [] }, mapas = {};
    const somar = (g, k, novo, v) => { const m = mapas[g] || (mapas[g] = new Map()); let x = m.get(k); if (!x) { x = { valor: 0, vezes: 0, ...novo() }; m.set(k, x); out[g].push(x); } x.valor += v; x.vezes++; };
    for (const t of S.tx) {
      if (mesDe(S, t, ix) !== mes) continue;
      const p = papel(S, t, ix);
      if (p.tipo === 'entrou') somar('entrou', chave(t.desc) || t.id, () => ({ nome: titulo(nomeLimpo(t)) }), t.valor);
      else if (p.tipo !== 'gasto') continue;
      else if (p.grupo === 'dia') somar('dia', t.categoria, () => ({ nome: (ix.cats.get(t.categoria) || ix.cats.get('outros')).nome, categoria: t.categoria }), -t.valor);
      else if (p.grupo === 'parcelas') somar('parcelas', t.id, () => ({ nome: titulo(nomeLimpo(t)), parcela: t.parcela, conta: t.conta }), -t.valor);
      else somar(p.grupo, p.rec ? 'r' + p.rec.id : chave(t.desc) || t.id, () => ({ nome: p.rec ? p.rec.nome : titulo(nomeLimpo(t)) }), -t.valor);
    }
    for (const g in out) { out[g].forEach(x => { x.valor = arred(x.valor); }); out[g].sort((a, b) => b.valor - a.valor); }
    return out;
  }

  // ---------- Limites, teto e reserva ----------
  const PERTO = 0.8; // avisa a partir de 80%
  function juntarCompras(S) { // a versão 1.11 separou Compras em quatro; aqui tudo volta para uma só
    const eram = ['online', 'roupas', 'casa'], muda = (x) => x && eram.includes(x.categoria) && !!(x.categoria = 'compras');
    const l = S.tx.filter(muda); [S.regras, S.recorrentes, S.compromissos].forEach(a => (a || []).forEach(muda));
    const lm = S.limites || {}, v = eram.reduce((a, k) => { const x = +lm[k] || 0; delete lm[k]; return a + x; }, 0); if (v && !lm.compras) lm.compras = arred(v);
    return l;
  }
  function limitesDoMes(S, mes) {
    const r = resumo(S, mes), teto = +(S.config && S.config.teto) || 0, l = [];
    const item = (id, nome, gasto, limite) => l.push({ id, nome, gasto: arred(Math.max(0, gasto)), limite, uso: Math.max(0, gasto) / limite, nivel: gasto >= limite ? 100 : gasto >= limite * PERTO ? 80 : 0 });
    if (teto > 0) item('teto', 'Teto geral', r.saiu, teto);
    const cats = Object.entries(S.limites || {}).filter(x => +x[1] > 0).map(([c, v]) => [c, +v, r.categorias[c] || 0]).sort((a, b) => b[2] / b[1] - a[2] / a[1]);
    for (const [c, v, g] of cats) item('cat:' + c, categoria(S, c).nome, g, v);
    return l;
  }
  // Só o que subiu de nível desde o último aviso. "vistos" = { mes, niveis: { id: 80 | 100 } }
  function alertasNovos(S, mes, vistos) {
    const antes = vistos && vistos.mes === mes ? vistos.niveis || {} : {};
    const novos = limitesDoMes(S, mes).filter(x => x.nivel > (antes[x.id] || 0));
    return { novos, vistos: { mes, niveis: { ...antes, ...Object.fromEntries(novos.map(x => [x.id, x.nivel])) } } };
  }
  const investimentos = (S) => (S.conexoes || []).flatMap(c => (c.invest || []).map(i => ({ ...i, banco: c.banco })));
  const movimentoReserva = (S, desde) => -soma(S.tx.filter(t => t.categoria === 'guardado' && !t.ignorar && t.data >= desde), t => t.valor);
  // Com saldo vindo do banco, ele manda. Sem isso, parte do valor que você informou e acompanha o que entra e sai.
  function reserva(S, mes) {
    const c = S.reserva || {}, todos = investimentos(S), usados = todos.filter(i => !(c.fora || []).includes(i.id)), doBanco = usados.length > 0;
    const total = doBanco ? soma(usados, i => i.saldo) + (+c.outro || 0) : (+c.base || 0) + movimentoReserva(S, c.desde || '0000');
    return { total: arred(Math.max(0, total)), meta: +c.meta || 0, doBanco, itens: todos.map(i => ({ ...i, conta: usados.includes(i) })), outro: +c.outro || 0, noMes: resumo(S, mes).guardado, definida: doBanco || c.desde != null || +c.meta > 0 };
  }
  function informarReserva(S, total, hoje) { S.reserva = { ...(S.reserva || {}), desde: hoje, base: arred(total - movimentoReserva(S, hoje)) }; }

  // ---------- O que ainda falta pagar ----------
  // Cada conta tem uma chave: r = conta ou assinatura do mês, p = parcela do mês, c = conta avulsa. "baixas" guarda a resposta: pago, não vai pagar ou nova data.
  const soManual = (S) => !(S.conexoes || []).length && !(S.todasTx || S.tx).some(t => t.origem !== 'manual');
  const somaDias = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  // Quais contas do mês já foram pagas. Perto da virada, o banco antecipa ou atrasa: pago dia 2 pode ser a conta do dia 30.
  function pagasNoMes(S, m) {
    const ini = somaMes(m, -1) + '-25', fim = somaMes(m, 1) + '-05', l = (S.todasTx || S.tx).filter(t => t.valor < 0 && !t.ignorar && ((t.data >= ini && t.data <= fim) || t.recMes === m)), vistas = new Set();
    for (const t of l) {
      const r = recorrenteDe(S, t); if (!r) continue;
      const d = +t.data.slice(8), q = t.recMes || somaMes(t.data.slice(0, 7), +r.dia >= 25 && d <= 5 ? -1 : +r.dia <= 5 && d >= 25 ? 1 : 0);
      if (q === m) vistas.add(r.id);
    }
    for (const r of S.recorrentes || []) { // cadastrada à mão, com outro nome no extrato: o mesmo valor, perto do dia
      if (r.auto || vistas.has(r.id)) continue; const venc = m + '-' + p2(Math.min(+r.dia || 1, diasNoMes(m)));
      if (l.some(t => !recorrenteDe(S, t) && mesmoPagamento(t, r.nome, r.valor, venc) && (!r.titular || donoDaConta(S, t.conta) === r.titular))) vistas.add(r.id);
    }
    return vistas;
  }
  // Mesmo valor e até 5 dias de diferença: basta o nome parecido ou um valor com centavos, que dificilmente se repete
  const mesmoPagamento = (t, nome, valor, data) => t.origem !== 'manual' && t.valor < 0 && Math.abs(t.valor + valor) < 0.005 && difDias(t.data, data) <= 5 && (Math.round(valor * 100) % 100 !== 0 || semAcento(nome).toUpperCase().split(/[^A-Z]+/).some(x => x.length >= 4 && semAcento(t.desc).toUpperCase().includes(x)));
  function agenda(S, hoje) {
    const mes = hoje.slice(0, 7), ant = somaMes(mes, -1), todas = S.todasTx || S.tx, baixas = S.baixas || {}, manual = soManual(S), out = [], ct = indice(S).ct;
    const vence = (m, d) => m + '-' + p2(Math.min(+d || diasNoMes(m), diasNoMes(m)));
    const por = (o, pergunta, criado) => {
      const b = baixas[o.k] || {}; if (b.s === 'nao' || (b.s === 'pago' && todas.some(t => t.id === b.tx))) return;
      const pode = pergunta == null ? manual : !!pergunta, nova = !criado || o.data >= criado;
      if (o.mes === ant && !b.q && !(pode && criado && nova)) return; // do mês passado, só o que a pessoa pediu para cobrar
      out.push({ ...o, quando: b.q || o.data, adiada: !!b.q, perguntar: pode && (nova || !!b.q) });
    };
    const recs = (S.recorrentes || []).filter(r => !r.inativo), grupos = parcelamentos(S, hoje);
    for (const m of [ant, mes]) {
      const pagas = recs.length ? pagasNoMes(S, m) : null;
      for (const rec of recs) if (!pagas.has(rec.id) && !(rec.desde > m)) por({ k: `r:${rec.id}:${m}`, mes: m, ref: rec, nome: rec.nome, valor: +rec.valor, data: vence(m, rec.dia || 1), tipo: rec.tipo }, rec.perguntar, rec.criado);
      for (const g of parcelasNoMes(grupos, m)) {
        if (g.meses.has(m) || (g.auto && m === ant)) continue;
        const c = ct.get(g.conta); if (g.auto && c && c.tipo === 'cartao' && +c.vence && vence(m, c.vence) < hoje) continue; // a fatura já venceu: se a parcela não veio, não é algo a pagar
        const n = difMes(g.inicio, m) + 1, o = { mes: m, nome: `${g.nome} (${n}/${g.total})`, valor: g.valor, data: vence(m, g.dia || (c && c.vence)), tipo: 'parcelas' };
        if (g.auto) out.push({ ...o, quando: o.data, adiada: false, perguntar: false });
        else por({ ...o, k: `p:${g.id}:${m}`, ref: (S.parcelamentos || []).find(p => p.id === g.id), n }, g.perguntar, g.criado);
      }
    }
    for (const c of S.compromissos || []) {
      if (todas.some(t => mesmoPagamento(t, c.nome, c.valor, c.data))) continue; // já chegou pelo banco ou por arquivo
      por({ k: 'c:' + c.id, mes: c.data.slice(0, 7), ref: c, nome: c.nome, valor: +c.valor, data: c.data, tipo: 'avulsa' }, c.perguntar !== false, null);
    }
    return out.sort((a, b) => a.quando.localeCompare(b.quando) || a.nome.localeCompare(b.nome));
  }
  const aVencer = (S, hoje) => agenda(S, hoje).filter(x => x.quando.slice(0, 7) <= hoje.slice(0, 7)); // até o fim deste mês
  const perguntas = (S, hoje) => agenda(S, hoje).filter(x => x.perguntar && x.quando <= hoje);
  // Para a notificação: no dia e, sem resposta, mais duas vezes nos dias seguintes
  function novasPerguntas(S, hoje, vistos) {
    const antes = (vistos && vistos.contas) || {}, contas = {}, novas = [];
    for (const x of perguntas(S, hoje)) {
      const v = antes[x.k], mesma = v && v.q === x.quando;
      if (!mesma || (v.d < hoje && v.n < 3)) { novas.push(x); contas[x.k] = { q: x.quando, d: hoje, n: mesma ? v.n + 1 : 1 }; } else contas[x.k] = v;
    }
    return { novas, contas };
  }
  function registrarPagamento(S, x, op) {
    const c = S.contas.find(k => k.id === op.conta), t = { id: novoId(), conta: op.conta, data: op.data, desc: x.ref.nome, valor: -arred(op.valor), origem: 'manual' };
    if (x.k[0] === 'r') { t.rec = x.ref.id; t.recMes = x.mes; }
    if (x.k[0] === 'p') { t.parc = x.ref.id; t.parcela = { n: x.n, total: x.ref.total }; }
    if (c && c.tipo === 'cartao') t.mesFatura = x.k[0] === 'p' ? x.mes : mesDaFatura(t.data, c);
    t.categoria = x.ref.categoria || classificar(S, t, c); if (x.ref.categoria) t.catManual = true;
    if (t.categoria === 'outros' && x.tipo === 'assinaturas') t.categoria = 'assinaturas';
    x.ref.conta = op.conta; S.tx.push(t); (S.baixas = S.baixas || {})[x.k] = { s: 'pago', tx: t.id };
    return t;
  }
  function limparBaixas(S, hoje) { // respostas antigas não precisam ficar
    const lim = somaMes(hoje.slice(0, 7), -3), b = S.baixas || {};
    S.compromissos = (S.compromissos || []).filter(c => !(b['c:' + c.id] && b['c:' + c.id].s && c.data.slice(0, 7) < lim));
    const vivos = new Set(S.compromissos.map(c => 'c:' + c.id));
    for (const k of Object.keys(b)) if (k[0] === 'c' ? !vivos.has(k) : k.slice(-7) < lim) delete b[k];
  }
  function podeGastar(S, hoje) {
    const mes = hoje.slice(0, 7), r = resumo(S, mes), prev = rendaPrevista(S, mes);
    const renda = Math.max(r.entrou, prev), falta = soma(aVencer(S, hoje), x => x.valor);
    const valor = arred(renda + r.recebido - r.enviado - r.saiu - Math.max(0, r.guardado) - falta);
    const dias = diasNoMes(mes) - +hoje.slice(8) + 1;
    const aindaEntra = arred(Math.max(0, renda - r.entrou)); // parte da renda que ainda não caiu na conta
    return { valor, porDia: arred(Math.max(0, valor) / dias), dias, renda, falta, temRenda: renda > 0, saiu: r.saiu, guardado: Math.max(0, r.guardado), trocas: arred(r.recebido - r.enviado), entrou: r.entrou, aindaEntra, garantido: arred(valor - aindaEntra) };
  }
  // ---------- Posso comprar? ----------
  function diaADia(S, hoje) { // gasto típico do dia a dia em um mês
    const mes = hoje.slice(0, 7), primeiro = S.tx.reduce((m, t) => t.data < m ? t.data : m, '9999');
    const l = [1, 2, 3].map(i => somaMes(mes, -i)).filter(m => primeiro <= m + '-07').map(m => resumo(S, m).grupos.dia).filter(v => v > 0);
    return l.length ? { valor: arred(soma(l) / l.length), meses: l.length } : { valor: arred(Math.max(0, resumo(S, mes).grupos.dia) / +hoje.slice(8) * diasNoMes(mes)), meses: 0 };
  }
  function simularCompra(S, hoje, o) {
    const mes = hoje.slice(0, 7), vezes = Math.max(1, +o.vezes || 1), valor = arred(o.valor), parcela = arred(valor / vezes), p = podeGastar(S, hoje), dia = diaADia(S, hoje), f = futuro(S, hoje, 13 + vezes);
    const renda = f[0].renda || p.renda; if (!(renda > 0)) return { semRenda: true };
    const serie = [{ mes, sobra: arred(p.valor - Math.max(0, dia.valor - resumo(S, mes).grupos.dia)) }, ...f.map(x => ({ mes: x.mes, sobra: arred(renda - x.total - dia.valor) }))];
    const c = S.contas.find(x => x.id === o.conta && x.tipo === 'cartao'), atraso = c ? Math.max(0, difMes(mes, mesDaFatura(hoje, c))) : 0, folga = renda * 0.05;
    const ver = (i) => { const l = serie.slice(i, i + vezes).map(x => ({ ...x, com: arred(x.sobra - parcela) })), pior = l.reduce((a, b) => b.com < a.com ? b : a); return { meses: l, pior, nivel: pior.com < 0 ? 'nao' : pior.com < folga ? 'aperta' : 'cabe' }; };
    const opcoes = []; for (let i = atraso; i <= atraso + 12; i++) opcoes.push({ compra: somaMes(mes, i - atraso), primeira: serie[i].mes, ...ver(i) });
    const agora = opcoes[0], max = Math.max(...opcoes.map(x => x.pior.com)), melhor = opcoes.find(x => x.pior.com >= max - Math.max(20, renda * 0.02)), cabe = opcoes.find(x => x.nivel === 'cabe') || null;
    const acabam = parcelamentos(S, hoje).filter(g => g.fim >= agora.primeira && g.fim < melhor.primeira).map(g => ({ nome: g.nome, valor: g.valor, fim: g.fim }));
    let junto = 0, aVista = null; for (const x of serie) { junto += Math.max(0, x.sobra); if (junto >= valor) { aVista = x.mes; break; } }
    const teto = !S.pessoa && +(S.config && S.config.teto) || 0, passaTeto = teto > 0 ? agora.meses.filter(x => renda - x.sobra + parcela > teto).map(x => x.mes) : [];
    return { parcela, vezes, valor, renda, dia, agora, melhor, cabe, acabam, aVista, teto, passaTeto, jaNegativo: agora.meses.some(x => x.sobra < 0), aindaEntra: p.aindaEntra };
  }
  // ---------- Resumo da semana ----------
  function resumoSemana(S, hoje) { // de domingo a sábado que passou, e o que dá para gastar nos próximos 7 dias
    const ix = indice(S), ini = somaDias(hoje, -7), antes = somaDias(hoje, -14), mes = hoje.slice(0, 7), cat = {}; let gasto = 0, anterior = 0;
    for (const t of S.tx) {
      if (t.data < antes || t.data >= hoje) continue; const p = papel(S, t, ix); if (p.tipo !== 'gasto' || p.grupo !== 'dia' || p.semDetalhe) continue;
      if (t.data >= ini) { gasto -= t.valor; cat[t.categoria] = (cat[t.categoria] || 0) - t.valor; } else anterior -= t.valor;
    }
    const p = podeGastar(S, hoje), r = resumo(S, mes), teto = +(S.config && S.config.teto) || 0, top = Object.entries(cat).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0];
    const livre = Math.max(0, Math.min(p.temRenda ? p.valor : Infinity, teto ? teto - r.saiu - p.falta : Infinity)), dias = Math.min(7, p.dias);
    return { gasto: arred(gasto), anterior: arred(anterior), top: top ? { id: top[0], nome: ix.cats.get(top[0]).nome, valor: arred(top[1]) } : null, teto, usoTeto: teto ? r.saiu / teto : 0, parteMes: +hoje.slice(8) / diasNoMes(mes), livre: isFinite(livre) ? arred(livre) : null, ate: somaDias(hoje, dias - 1), semana: isFinite(livre) ? arred(livre / p.dias * dias) : null, aindaEntra: p.aindaEntra, ini, fim: somaDias(hoje, -1) };
  }
  // ---------- O que se repete, pelos últimos 3 meses ----------
  // Assinatura entra na primeira cobrança; conta fixa (luz, aluguel, empréstimo), com 2 meses; o resto, só com 3 meses de dia e valor parecidos.
  const marca = (k) => { const m = STREAMINGS.exec(k); return m && !/^(CLUBE|ASSINATURA|MAX)$/.test(m[0]) ? m[0].trim() : ''; };
  const mesmoNome = (a, b) => a === b || (a.length >= 4 && b.includes(a)) || (b.length >= 4 && a.includes(b)) || (!!marca(a) && marca(a) === marca(b));
  // Empresa conhecida (Netflix, Enel, Sabesp, seguradora...): entra sozinha. As outras esperam a pessoa dizer se reconhece.
  const CONHECIDAS = ['assinaturas', 'contas', 'moradia', 'seguros', 'emprestimo', 'educacao', 'saude'];
  const conhecida = (k) => !!marca(k) || PALAVRAS.some(([id, re]) => CONHECIDAS.includes(id) && re.test(k));
  const perto = (a, b) => Math.abs(a - b) <= Math.max(a, b) * 0.15;
  function acharContas(S, hoje) {
    const mes = hoje.slice(0, 7), ini = somaMes(mes, -3) + '-01', lim70 = somaDias(hoje, -70), ix = indice(S), nao = new Set((S.naoRecorrentes || []).map(n => chave(n))), mapa = new Map();
    const recs = S.recorrentes = S.recorrentes || []; let mudou = false;
    for (const t of S.tx) {
      if (t.valor >= 0 || t.ignorar || t.data > hoje || t.data < ini || t.rec || (t.parcela && t.parcela.total > 1)) continue;
      const cat = ix.cats.get(t.categoria) || ix.cats.get('outros'); if (cat.grupo === 'neutro' || cat.grupo === 'entrada' || HABITO.includes(cat.id)) continue;
      const k = chave(t.desc); if (k.length < 3 || nao.has(k)) continue;
      const r = recorrenteDe(S, t); if (r && !r.auto) continue;
      const d = donoDaConta(S, t.conta) || '', g = d + '|' + k; (mapa.get(g) || mapa.set(g, { k, d, l: [], ks: new Set([k]) }).get(g)).l.push(t);
    }
    // O banco às vezes muda o nome de um mês para o outro ("Spotify", depois "Dl Spotify P4a51"): mesmo valor e cobranças longe uma da outra são a mesma conta
    const gs = [...mapa.entries()];
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const a = gs[i][1], b = gs[j][1]; if (a.fora || b.fora || a.d !== b.d || !mesmoNome(a.k, b.k) || !a.l.every(x => b.l.every(y => difDias(x.data, y.data) >= 20)) || !perto(-a.l[a.l.length - 1].valor, -b.l[b.l.length - 1].valor)) continue;
      a.l.push(...b.l); b.ks.forEach(k => a.ks.add(k)); a.k = a.k.includes(b.k) ? b.k : b.k.includes(a.k) ? a.k : marca(a.k); b.fora = true; mapa.delete(gs[j][0]);
    }
    const vivas = new Set(), porConta = (l) => new Set(l.map(t => t.data.slice(0, 7))).size;
    for (const { k, d, l, ks } of mapa.values()) {
      l.sort((a, b) => a.data.localeCompare(b.data));
      const cat = ix.cats.get(l[l.length - 1].categoria) || {}, assin = cat.id === 'assinaturas', fixa = cat.grupo === 'fixas'; let grupos = [l], dividiu = false;
      if (!assin && l.length / porConta(l) > 1.25) { // mais de uma por mês: só separa pelo valor se for conta fixa
        if (!fixa) continue; grupos = []; dividiu = true;
        for (const t of l) { const q = grupos.find(x => Math.abs(x[0].valor - t.valor) <= Math.abs(x[0].valor) * 0.05); if (q) q.push(t); else grupos.push([t]); }
        grupos = grupos.filter(q => q.length / porConta(q) <= 1.25);
      }
      for (const q of grupos) {
        const ult = q[q.length - 1], vs = q.slice(-3).map(t => -t.valor), med = soma(vs) / vs.length, dias = q.slice(-3).map(t => +t.data.slice(8)), alcance = Math.max(...dias) - Math.min(...dias), varia = Math.max(...vs.map(v => Math.abs(v - med))) / med;
        if (assin ? ult.data < somaDias(hoje, -45) : porConta(q) < (fixa ? 2 : 3) || difMes(ult.data.slice(0, 7), mes) > 1 || varia > (fixa ? 0.6 : 0.15) || Math.min(alcance, 30 - alcance) > (fixa ? 8 : 6)) continue;
        if (!conhecida(k) && !recs.some(x => x.auto && x.ok && chave(x.chave) === k)) continue; // desconhecida: vai para "Você reconhece?"
        const media = !assin && varia > 0.02, ord = dias.slice().sort((a, b) => a - b);
        const n = { valor: arred(media ? med : -ult.valor), dia: assin || alcance > 15 ? +ult.data.slice(8) : ord[ord.length >> 1], ult: ult.data, media, meses: porConta(q), chave: k, nome: titulo(marca(k) || nomeLimpo(ult)) };
        let r = recs.find(x => x.auto && (chave(x.chave) === k || ks.has(chave(x.chave))) && (x.titular || '') === d && (!dividiu || Math.abs(x.valor - n.valor) <= n.valor * 0.05) && !vivas.has(x.id));
        if (!r) { r = { id: novoId(), nome: titulo(nomeLimpo(ult)), tipo: assin ? 'assinaturas' : 'fixas', chave: k, auto: true, criado: hoje, perguntar: false, categoria: ult.categoria, ...(dividiu ? { porValor: true } : {}), ...(d ? { titular: d } : {}) }; recs.push(r); mudou = true; }
        vivas.add(r.id); for (const c in n) if (r[c] !== n[c]) { r[c] = n[c]; mudou = true; }
      }
    }
    // tira a repetida que já tinha sido criada, por outra automática ou por uma que a pessoa cadastrou
    const antes = recs.length, dupla = (r) => r.auto && !vivas.has(r.id) && recs.some(x => x !== r && (x.titular || r.titular || '') === (r.titular || '') && (vivas.has(x.id) || !x.auto) && !x.porValor && mesmoNome(chave(x.chave || x.nome), chave(r.chave)) && perto(x.valor, r.valor));
    S.recorrentes = recs.filter(r => !dupla(r) && !(r.auto && r.ult && r.ult < lim70) && !(r.auto && !r.ok && !conhecida(chave(r.chave)))); // as que entraram antes sem pergunta voltam para a confirmação
    return mudou || S.recorrentes.length !== antes;
  }
  // "Foi este pagamento": liga a conta ao lançamento que já está no app e aprende o nome para os próximos meses
  function ligarPagamento(S, x, t) {
    (S.baixas = S.baixas || {})[x.k] = { s: 'pago', tx: t.id }; if (x.k[0] !== 'r') return;
    t.rec = x.ref.id; t.recMes = x.mes; const k = chave(t.desc), l = S.tx.filter(y => y.valor < 0 && chave(y.desc) === k);
    if (k.length >= 3 && !x.ref.auto && l.length / new Set(l.map(y => y.data.slice(0, 7))).size <= 1.25) x.ref.chave = k; // nome genérico, como "pagamento de boleto", não serve
  }
  function candidatos(S, x) { // pagamentos que podem ser desta conta: valor e data mais próximos primeiro
    return S.tx.filter(t => t.valor < 0 && !t.ignorar && !t.rec && !recorrenteDe(S, t) && !(t.parcela && t.parcela.total > 1) && difDias(t.data, x.data) <= 12 && Math.abs(-t.valor - x.valor) <= x.valor * 0.5 && !Object.values(S.baixas || {}).some(b => b.tx === t.id))
      .sort((a, b) => (Math.abs(-a.valor - x.valor) / x.valor + difDias(a.data, x.data) / 30) - (Math.abs(-b.valor - x.valor) / x.valor + difDias(b.data, x.data) / 30)).slice(0, 5);
  }
  function futuro(S, hoje, n) {
    const ps = parcelamentos(S, hoje), recs = (S.recorrentes || []).filter(r => !r.inativo), mes = hoje.slice(0, 7);
    const renda = rendaPrevista(S, mes) || resumo(S, mes).entrou;
    const fixas = soma(recs.filter(r => r.tipo === 'fixas'), r => +r.valor), assin = soma(recs.filter(r => r.tipo === 'assinaturas'), r => +r.valor);
    return Array.from({ length: n || 12 }, (_, i) => {
      const m = somaMes(mes, i + 1), l = parcelasNoMes(ps, m), parcelas = soma(l, g => g.valor);
      const avulsas = soma(agenda(S, hoje).filter(x => x.tipo === 'avulsa' && x.quando.slice(0, 7) === m), x => x.valor), total = arred(parcelas + fixas + assin + avulsas);
      return { mes: m, parcelas, avulsas, fixas, assinaturas: assin, total, renda, livre: arred(renda - total), terminam: ps.filter(g => g.fim === m) };
    });
  }

  // ---------- Por que não sobra ----------
  function diagnostico(S, mes, hoje, fmt) {
    const R = fmt || (v => 'R$ ' + v.toFixed(2)), out = [], r = resumo(S, mes), ix = indice(S);
    const atual = mes === hoje.slice(0, 7), dia = atual ? +hoje.slice(8) : 31;
    const renda = atual ? Math.max(r.entrou, rendaPrevista(S, mes)) : r.entrou;
    const presos = arred(r.grupos.fixas + r.grupos.parcelas + r.grupos.assinaturas);
    if (r.semDetalhe > 0) out.push({ peso: 100, tipo: 'aviso', txt: `${R(r.semDetalhe)} são pagamento de fatura sem as compras do cartão. Conecte ou importe o cartão para ver no que foi gasto.` });
    if (renda > 0 && presos > 0) {
      const pc = Math.round(presos / renda * 100);
      if (pc >= 50) out.push({ peso: 90, tipo: 'ruim', txt: `${pc}% da sua renda já sai comprometida com contas fixas, parcelas e assinaturas. São ${R(presos)} antes de qualquer gasto do dia a dia.` });
      if (r.grupos.parcelas / renda >= 0.2) out.push({ peso: 80, tipo: 'ruim', txt: `Só as parcelas levam ${Math.round(r.grupos.parcelas / renda * 100)}% da renda. Cada parcela nova aperta os próximos meses também.` });
    }
    const ant = [1, 2, 3].map(i => somaMes(mes, -i)).filter(m => S.tx.some(t => t.data.slice(0, 7) === m)).map(m => resumo(S, m, dia));
    if (ant.length >= 2) {
      const agora = resumo(S, mes, dia);
      Object.keys(agora.categorias).filter(c => (ix.cats.get(c) || {}).grupo === 'dia' && c !== 'estorno' && c !== 'outros').map(c => {
        const media = soma(ant, a => a.categorias[c] || 0) / ant.length;
        return { c, sobe: agora.categorias[c] - media, media };
      }).filter(x => x.sobe >= 50 && x.sobe >= x.media * 0.2).sort((a, b) => b.sobe - a.sobe).slice(0, 2)
        .forEach((x, i) => out.push({ peso: 70 - i, tipo: 'ruim', cat: x.c, txt: `${ix.cats.get(x.c).nome} está ${R(arred(x.sobe))} acima da sua média${atual ? ' até este dia do mês' : ''}.` }));
    }
    const peq = r.lancamentos.filter(t => { const p = papel(S, t, ix); return p.tipo === 'gasto' && p.grupo === 'dia' && t.valor < 0 && t.valor > -30; });
    const tp = -soma(peq, t => t.valor);
    if (peq.length >= 10 && tp >= 100) out.push({ peso: 60, tipo: 'ruim', txt: `${peq.length} compras de menos de R$ 30 somaram ${R(tp)}. Uma a uma quase não aparecem.` });
    if (r.categorias.tarifas > 0) out.push({ peso: 65, tipo: 'ruim', cat: 'tarifas', txt: `${R(r.categorias.tarifas)} foram para juros e tarifas.` });
    if (r.grupos.assinaturas > 0) out.push({ peso: 40, tipo: 'info', txt: `Suas assinaturas custam ${R(arred(r.grupos.assinaturas * 12))} por ano no ritmo deste mês.` });
    if (atual) {
      for (const a of aumentos(S)) if (difMes(a.data.slice(0, 7), mes) <= 1) out.push({ peso: 55, tipo: 'ruim', txt: `${a.rec.nome} subiu de ${R(a.de)} para ${R(a.para)}.` });
      const prox = parcelamentos(S, hoje).find(g => !g.encerrado && difMes(mes, g.fim) <= 3);
      if (prox) out.push({ peso: 35, tipo: 'bom', txt: `${titulo(prox.nome)} termina em ${nomeMes(prox.fim)} e libera ${R(prox.valor)} por mês.` });
    }
    const sem = r.categorias.outros || 0;
    if (r.saiu > 0 && sem / r.saiu > 0.15) out.push({ peso: 85, tipo: 'aviso', cat: 'outros', txt: `${R(sem)} estão sem categoria. Classifique para o diagnóstico ficar certo.` });
    return out.sort((a, b) => b.peso - a.peso);
  }

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // ---------- Análise: onde dá para economizar ----------
  // Só categorias em que cortar é uma escolha. Saúde, educação, doações e Pix para pessoas nunca viram sugestão de corte.
  const CORTES = {
    delivery: { parte: 0.3, um: 'pedido', vs: 'pedidos', como: ['Escolha antes os dias de pedir na semana e deixe comida pronta para os outros.', 'Retire no balcão quando der, para não pagar a entrega.', 'Tire o cartão salvo do aplicativo. Ter que digitar ajuda a evitar o pedido por impulso.'] },
    restaurante: { parte: 0.25, um: 'vez', vs: 'vezes', como: ['Leve comida ou lanche de casa em alguns dias da semana.', 'Defina um valor por semana para comer fora e pare quando ele acabar.'] },
    lazer: { parte: 0.25, um: 'gasto', vs: 'gastos', como: ['Separe um valor fixo no começo do mês e use só ele.', 'Troque um programa pago por um gratuito a cada semana.'] },
    compras: { parte: 0.25, um: 'compra', vs: 'compras', como: ['Espere 24 horas antes de fechar a compra. Se ainda fizer falta, compre.', 'Desligue as notificações de oferta das lojas.', 'Junte os pedidos para pagar menos frete.'] },
    transporte: { parte: 0.15, um: 'gasto', vs: 'gastos', como: ['Junte compromissos na mesma saída.', 'Compare o preço entre aplicativos, ou entre postos, antes de pagar.'] },
    mercado: { parte: 0.1, como: ['Vá com uma lista e o valor máximo já definido.', 'Troque várias idas pequenas por uma compra maior na semana.', 'Teste a marca mais barata em dois ou três itens que você sempre compra.'] }
  };
  // Mês atual: o que já saiu, comparado com o mês passado até o mesmo dia. O resto do mês é estimado pelo fim do mês passado.
  function analise(S, hoje, fmt) {
    const R = fmt || (v => 'R$ ' + v.toFixed(2)), R0 = (v) => R(Math.round(v)).replace(/[,.]00$/, ''), ix = indice(S), mes = hoje.slice(0, 7), dia = +hoje.slice(8), ant = somaMes(mes, -1), dm = diasNoMes(mes);
    const primeiro = S.tx.reduce((m, t) => t.data < m ? t.data : m, '9999'), temAnt = primeiro <= ant + '-07' && S.tx.some(t => t.data.slice(0, 7) === ant);
    const juntar = (m, ate) => {
      const o = { r: resumo(S, m, ate), cat: {}, cartao: 0 };
      for (const t of o.r.lancamentos) {
        if (ate && t.data.slice(0, 7) === m && +t.data.slice(8) > ate) continue;
        const p = papel(S, t, ix); if (p.tipo !== 'gasto') continue;
        if ((ix.ct.get(t.conta) || {}).tipo === 'cartao' && p.grupo !== 'parcelas') o.cartao -= t.valor;
        if (p.grupo !== 'dia' || p.semDetalhe) continue;
        const c = o.cat[t.categoria] || (o.cat[t.categoria] = { valor: 0, vezes: 0 }); c.valor -= t.valor; if (t.valor < 0) c.vezes++;
      }
      return o;
    };
    const a = juntar(mes, dia), b = temAnt ? juntar(ant, dia) : null, cheio = temAnt ? juntar(ant) : null, nomeAnt = MESES[ant.slice(5) - 1], zero = { valor: 0, vezes: 0 }, dicas = [];
    for (const id in CORTES) {
      const k = CORTES[id], x = a.cat[id] || zero, y = b ? b.cat[id] || zero : null, z = cheio ? cheio.cat[id] || zero : null;
      const resto = z ? Math.max(0, z.valor - y.valor) : x.valor / dia * (dm - dia), restoN = z ? Math.max(0, z.vezes - y.vezes) : x.vezes / dia * (dm - dia), fecha = x.valor + resto, sobe = y ? x.valor - y.valor : 0;
      if (x.valor <= 0 || fecha < 60) continue;
      let economia = 0, acao = '';
      if (k.um && Math.round(restoN) >= 1 && x.vezes + restoN >= 3) {
        const menos = Math.min(Math.round(restoN), Math.max(1, Math.round((x.vezes + restoN) * k.parte))), eco = Math.floor(Math.min(resto, menos * fecha / (x.vezes + restoN)));
        economia = eco; acao = ` Com ${menos} ${menos > 1 ? k.vs : k.um} a menos até o fim do mês, você economiza ${R0(eco)}.`;
      } else if (resto > 0) { economia = Math.floor(Math.min(resto, fecha * k.parte)); acao = ` Gastando um pouco menos até lá, você economiza ${R0(economia)}.`; }
      if (economia < 10) { economia = 0; acao = ''; }
      if (!economia && sobe < 30) continue;
      const comp = !y ? '' : Math.abs(sobe) < 10 ? `, quase o mesmo que em ${nomeAnt} até o dia ${dia}` : `, ${R0(Math.abs(sobe))} a ${sobe > 0 ? 'mais' : 'menos'} que em ${nomeAnt} até o dia ${dia}`;
      const txt = `Já foram ${R0(x.valor)}${k.um ? ` em ${x.vezes} ${x.vezes > 1 ? k.vs : k.um}` : ''}${comp}.${resto >= 10 ? ` ${z ? `Se o fim do mês for como o de ${nomeAnt}` : 'No ritmo de agora'}, fecha em ${R0(fecha)}.` : ''}${acao}`;
      dicas.push({ id, cat: id, nome: ix.cats.get(id).nome, economia, sobe, txt, como: k.como, limite: economia ? Math.ceil(((a.r.categorias[id] || 0) + resto - economia) / 10) * 10 : 0 });
    }
    dicas.sort((p, q) => q.economia - p.economia || q.sobe - p.sobe);
    const total = soma(dicas, d => d.economia), renda = Math.max(a.r.entrou, rendaPrevista(S, mes)), parc = a.r.grupos.parcelas;
    if (renda > 0 && a.cartao + parc >= renda * 0.3) {
      const d = b ? a.cartao - b.cartao : 0;
      dicas.push({ id: 'cartao', nome: 'Cartão de crédito', economia: 0, txt: `O cartão já levou ${Math.round((a.cartao + parc) / renda * 100)}% da renda do mês: ${R0(a.cartao)} em compras à vista e ${R0(parc)} em parcelas.${Math.abs(d) >= 30 ? ` À vista, são ${R0(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que em ${nomeAnt} até o dia ${dia}.` : ''}`, como: ['Para o que falta do mês, prefira débito ou Pix: o dinheiro sai na hora e fica mais fácil perceber.', 'Evite parcela nova agora. Ela já começa ocupando a renda do mês que vem.'] });
    }
    const assin = new Map(); // as deste mês e as do mês passado, porque algumas ainda vão ser cobradas
    for (const r of [cheio, a]) if (r) for (const t of r.r.lancamentos) {
      const p = papel(S, t, ix); if (p.tipo !== 'gasto' || p.grupo !== 'assinaturas' || t.valor >= 0) continue;
      assin.set(p.rec ? 'r' + p.rec.id : chave(t.desc) || t.id, { nome: p.rec ? p.rec.nome : titulo(nomeLimpo(t)), valor: -t.valor });
    }
    const la = [...assin.values()].sort((p, q) => q.valor - p.valor);
    if (la.length >= 2) dicas.push({ id: 'assinaturas', nome: 'Assinaturas', economia: 0, txt: `São ${la.length}, somando ${R(soma(la, x => x.valor))} por mês: ${la.slice(0, 6).map(x => `${x.nome} (${R(x.valor)})`).join(', ')}${la.length > 6 ? ` e mais ${la.length - 6}` : ''}.`, como: ['Cancele a que ninguém usou neste mês. Dá para assinar de novo quando fizer falta.', `A mais cara, ${la[0].nome}, custa ${R0(la[0].valor * 12)} por ano.`] });
    const pix = a.r.categorias.pessoas || 0;
    if (pix >= 50 && pix >= a.r.saiu * 0.1) dicas.push({ id: 'pessoas', cat: 'pessoas', nome: 'Pix para pessoas', economia: 0, txt: `São ${R0(pix)} neste mês sem dizer no que foram gastos. Pode haver mercado ou serviço escondido aqui.`, como: ['Abra os maiores e escolha a categoria certa. O app aprende e repete nos próximos.'] });
    const juros = a.r.categorias.tarifas || 0;
    if (juros >= 5) dicas.push({ id: 'tarifas', cat: 'tarifas', nome: 'Juros e tarifas', economia: 0, txt: `Já foram ${R0(juros)} neste mês. Esse dinheiro já saiu, mas dá para evitar no próximo.`, como: ['Veja nos lançamentos o que foi cobrado: fatura em atraso, cheque especial ou tarifa da conta.', 'Pague a fatura inteira e na data.'] });
    return { vazio: !a.r.lancamentos.length, mes, ant: temAnt ? ant : '', dia, entrou: a.r.entrou, saiu: a.r.saiu, saiuAnt: b ? b.r.saiu : 0, total, dicas, semCategoria: a.r.saiu > 0 ? ((a.r.categorias.outros || 0) + a.r.semDetalhe) / a.r.saiu : 0 };
  }
  const nomeMes = (m) => { const [a, x] = m.split('-'); return MESES[x - 1] + ' de ' + a; };

  // ---------- Open Finance ----------
  function dePluggy(S, l, conta) {
    const t = { id: 'p' + l.id, extId: l.id, conta: conta.id, data: l.data, desc: l.desc, valor: arred(l.valor), origem: 'pluggy' };
    if (l.pendente) t.pendente = true;
    if (l.catBanco) t.catBanco = l.catBanco;
    if (conta.tipo === 'cartao') {
      const p = l.parcela || lerParcela(l.desc);
      if (p && p.total > 1 && t.valor < 0) t.parcela = p;
      t.mesFatura = l.mesFatura || mesDaFatura(l.data, conta);
    }
    t.categoria = classificar(S, t, conta);
    return t;
  }
  // Junta o que veio do banco. "desde" é o começo do período consultado.
  function aplicarPluggy(S, conta, lista, desde) {
    const daConta = S.tx.filter(t => t.conta === conta.id);
    const r = conciliar(daConta, lista.map(l => dePluggy(S, l, conta)));
    // O banco pode apagar um lançamento pendente; se sumiu da consulta, some daqui também.
    const removidos = lista.length ? daConta.filter(t => t.origem === 'pluggy' && t.data > desde && !r.usados.has(t.id)) : [];
    const fora = new Set(removidos.map(t => t.id));
    S.tx = S.tx.filter(t => !fora.has(t.id)).concat(r.novos);
    return { novos: r.novos, atualizados: r.atualizados, removidos };
  }

  return {
    composicao, limitesDoMes, alertasNovos, reserva, informarReserva, primeiroNome, donoDaConta, visao, CATEGORIAS, GRUPOS, categoriasDe, categoria, arred, soma, somaMes, difMes, diasNoMes, novoId, chave, numero, data, ehData, semAcento, lerParcela, classificar,
    marcarTransferencias, mesDaFatura, textoDe, lerOFX, lerCSV, faturaInvertida, prepararImportacao, conciliar, indice, mesDe, papel, recorrenteDe, resumo,
    parcelamentos, parcelasNoMes, nomeLimpo, titulo, sugerirRecorrentes, aumentos, rendaPrevista, diaADia, simularCompra, resumoSemana, acharContas, conhecida, ligarPagamento, candidatos, casaNome, juntarCompras, ENTRA, aVencer, agenda, perguntas, novasPerguntas, registrarPagamento, limparBaixas, soManual, somaDias, podeGastar, futuro, diagnostico, analise, nomeMes, aplicarPluggy
  };
});
