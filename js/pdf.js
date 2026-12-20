/* Leitura de extrato e fatura em PDF. Roda no aparelho: o arquivo não é enviado a lugar nenhum.
   Conhece conta e fatura do Nubank e do Santander. Outros bancos passam pela leitura geral (linhas com data e valor). */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./nucleo.js'));
  else raiz.LeitorPDF = fabrica(raiz.Nucleo);
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';
  const lim = (s) => N.semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const MES = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  const mesDe = (s) => MES[lim(s).slice(0, 3)] || 0, p2 = (n) => String(n).padStart(2, '0');
  const iso = (a, m, d) => { const r = `${a}-${p2(m)}-${p2(d)}`; return N.ehData(r) ? r : null; };
  const DIN = '(?:[-−–+]\\s*)?(?:R\\$\\s*)?(?:[-−–+]\\s*)?(?:\\d{1,3}(?:\\.\\d{3})+|\\d+),\\d{2}(?:\\s?[-−–](?!\\s*\\S)|\\s?[DC]\\b)?';
  const SO_DIN = new RegExp('^' + DIN + '$'), num = (s) => N.numero(String(s).replace(/[−–]/g, '-'));
  const ehDin = (s) => SO_DIN.test(String(s).trim());

  // ---------- Do PDF para linhas de texto ----------
  function linhasDe(itens, de, ate) {
    const l = itens.filter(i => i.t.trim() && i.x >= de && i.x < ate).sort((a, b) => b.y - a.y || a.x - b.x), out = [];
    for (const i of l) { const u = out[out.length - 1]; if (u && Math.abs(u.y - i.y) <= 2.5) u.itens.push({ ...i }); else out.push({ y: i.y, itens: [{ ...i }] }); }
    for (const u of out) {
      const j = []; // junta pedaços da mesma palavra ou do mesmo campo; colunas continuam separadas
      for (const i of u.itens.sort((a, b) => a.x - b.x)) { const a = j[j.length - 1], vao = a ? i.x - (a.x + a.w) : 99; if (a && vao < 4) { a.t += (vao < 1 || /\s$/.test(a.t) || /^\s/.test(i.t) ? '' : ' ') + i.t; a.w = i.x + i.w - a.x; } else j.push(i); }
      u.itens = j.map(i => ({ x: i.x, w: i.w, t: i.t.replace(/\s+/g, ' ').trim() })).filter(i => i.t); u.t = u.itens.map(i => i.t).join(' ');
    }
    return out;
  }
  const todas = (pags) => pags.flatMap(p => linhasDe(p.itens, -1e4, 1e4).map(l => ({ ...l, pag: p.n, larg: p.w })));
  function anoPor(d, m, ref, voltar) { // data sem ano: a mais recente que não passa da data do documento (menos as parcelas já pagas)
    const mesRef = N.somaMes(ref.slice(0, 7), -(voltar || 0)), a = +mesRef.slice(0, 4);
    const x = iso(a, m, Math.min(d, N.diasNoMes(`${a}-${p2(m)}`))); return x && (voltar ? x.slice(0, 7) <= mesRef : x <= ref) ? x : iso(a - 1, m, d);
  }

  // ---------- Nubank, conta ----------
  function nubankConta(ls) {
    let dia = null, sinal = 0, ult = null; const out = [], dito = { e: 0, s: 0 };
    for (const l of ls) {
      const m = /^(\d{2}) ([A-Za-zçÇ]{3,9})\.? (\d{4})\b/.exec(l.t), tot = /total de (entradas|saidas)/.exec(lim(l.t));
      if (m && mesDe(m[2]) && (tot || l.itens[0].t === m[0])) { dia = iso(m[3], mesDe(m[2]), +m[1]); ult = null; }
      const v = l.itens[l.itens.length - 1], din = ehDin(v.t) && v.x > l.larg * 0.6;
      if (tot) { sinal = tot[1] === 'entradas' ? 1 : -1; if (din && dia) dito[sinal > 0 ? 'e' : 's'] += Math.abs(num(v.t)); ult = null; continue; }
      const resto = din ? l.itens.slice(0, -1) : l.itens;
      if (din && dia && sinal && resto.length && !/^saldo/.test(lim(l.t))) {
        ult = { data: dia, valor: sinal * Math.abs(num(v.t)), desc: resto.map(i => i.t).join(' - '), _y: l.y, _p: l.pag, _x: resto[resto.length - 1].x, _n: resto.length };
        if (resto.length === 1) ult.desc = ult.desc.replace(/^(Transferência (?:enviada|recebida)(?: pelo Pix)?|Compra no (?:débito|crédito)) (?=\S)/i, '$1 - ');
        out.push(ult);
      } else if (ult && !din && l.pag === ult._p && ult._y - l.y < 16 && Math.abs(l.itens[0].x - ult._x) < 6 && ult._n > 1 && ult.desc.split(' - ').length < 3) { ult.desc += ' ' + l.t; ult._y = l.y; } // nome que quebrou de linha
      else ult = null;
    }
    const e = N.soma(out.filter(x => x.valor > 0), x => x.valor), s = -N.soma(out.filter(x => x.valor < 0), x => x.valor);
    return { banco: 'nubank', cartao: false, lancamentos: out, confere: dito.e + dito.s > 0 ? { ok: Math.abs(e - dito.e) < 0.02 && Math.abs(s - dito.s) < 0.02, lido: N.arred(e + s), dito: N.arred(dito.e + dito.s) } : null };
  }

  // ---------- Nubank, fatura ----------
  function nubankFatura(ls) {
    let venc = null;
    for (const l of ls) { const m = /(?:fatura|vencimento:?)\s+(\d{2})\s+([a-z]{3})\s+(\d{4})/.exec(lim(l.t)); if (m && mesDe(m[2])) { venc = iso(m[3], mesDe(m[2]), +m[1]); break; } }
    if (!venc) return null;
    const out = [], re = /^(\d{2}) ([A-Za-zçÇ]{3})\b\s*(?:[•·●*.]{2,}\s*\d{4}\s*)?(.*?)\s*((?:[-−–]\s*)?R\$\s*(?:[-−–]\s*)?[\d.]+,\d{2})$/;
    let dentro = false;
    ls.forEach((l, i) => {
      if (/^transacoes\b/.test(lim(l.t))) dentro = true; if (/^em cumprimento a regulacao/.test(lim(l.t))) dentro = false;
      const m = dentro && re.exec(l.t); if (!m || !mesDe(m[2])) return;
      let d = m[3].trim();
      if (!d) d = [ls[i - 1], ls[i + 1]].filter(x => x && x.pag === l.pag && Math.abs(x.y - l.y) < 9 && !re.test(x.t)).map(x => x.t).join(' ').trim(); // nome em duas linhas, com a data no meio
      if (!d || /^total\b|^saldo\b/i.test(d)) return;
      const v = num(m[4]), pago = /^pagamento (em|recebido)\b/i.test(d);
      out.push({ data: anoPor(+m[1], mesDe(m[2]), venc), valor: pago ? Math.abs(v) : -v, desc: pago ? 'Pagamento recebido' : d });
    });
    const tot = ls.map(l => /^(?:total a pagar|.*no valor de)\s+(R\$\s*[\d.]+,\d{2})/i.exec(l.t)).find(Boolean);
    return { banco: 'nubank', cartao: true, vence: venc, lancamentos: out, confere: conferir(out, tot && num(tot[1])) };
  }
  const gastosDe = (l) => N.arred(-N.soma(l.filter(x => !/^pagamento\b/i.test(x.desc)), x => x.valor));
  const conferir = (l, dito) => dito ? { ok: Math.abs(gastosDe(l) - dito) < 0.02, lido: gastosDe(l), dito } : null;

  // ---------- Santander, conta ----------
  function santanderConta(ls) {
    const cab = ls.map(l => /^([a-z]+)\/(\d{4})$/.exec(lim(l.itens[l.itens.length - 1].t))).find(m => m && mesDe(m[1])); if (!cab) return null;
    const ref = iso(+cab[2], mesDe(cab[1]), N.diasNoMes(`${cab[2]}-${p2(mesDe(cab[1]))}`)), ini = ls.findIndex(l => lim(l.t) === 'movimentacao'); if (ini < 0) return null;
    let colSaldo = 0, colDesc = 0, dia = null, ult = null, saldos = []; const out = [];
    for (const l of ls.slice(ini + 1)) {
      if (!colSaldo) { const s = l.itens.find(i => /^saldo ?\(r\$\)/.test(lim(i.t))); if (s) { colDesc = (l.itens.find(i => /^descricao/.test(lim(i.t))) || { x: 0 }).x; const mv = l.itens.find(i => /^movimento/.test(lim(i.t))); colSaldo = mv ? (mv.x + mv.w + s.x + s.w) / 2 : s.x; continue; } }
      const its = l.itens.slice(), m = /^(\d{2})\/(\d{2})(?=$|\s|[A-Z])/.exec(its[0].t);
      if (m && its[0].x < (colDesc ? colDesc - 8 : l.larg * 0.1)) { dia = anoPor(+m[1], +m[2], ref); const r = its[0].t.slice(5).trim(); if (r) its[0] = { ...its[0], t: r }; else its.shift(); }
      if (!its.length) continue;
      const din = its.filter(i => ehDin(i.t)), val = din.filter(i => i.x + i.w <= (colSaldo || l.larg * 0.82)), sal = din.filter(i => !val.includes(i)), txt = its.filter(i => !din.includes(i));
      if (/^saldo ?em/.test(lim(its[0].t))) { saldos.push(num((din[din.length - 1] || { t: '' }).t)); ult = null; if (saldos.length > 1) break; continue; }
      if (val.length && dia && txt.length) { ult = { data: dia, valor: num(val[0].t), desc: txt[0].t, _y: l.y, _p: l.pag, _x: txt[0].x }; if (ult.valor) out.push(ult); }
      else if (ult && !din.length && !sal.length && l.pag === ult._p && ult._y - l.y < 14 && Math.abs(its[0].x - ult._x) < 5) { ult.desc += ' ' + its[0].t; ult._y = l.y; }
      else ult = null;
    }
    const s = N.soma(out, x => x.valor), bom = saldos.length > 1 && saldos.every(isFinite);
    return { banco: 'santander', cartao: false, lancamentos: out, confere: bom ? { ok: Math.abs(saldos[0] + s - saldos[1]) < 0.02, lido: N.arred(saldos[0] + s), dito: saldos[1], saldo: true } : null };
  }

  // ---------- Santander, fatura (duas colunas por página) ----------
  function santanderFatura(pags, ls) {
    const i = ls.findIndex(l => /total a pagar|vencimento/.test(lim(l.t))), perto = i < 0 ? ls : ls.slice(i, i + 8).concat(ls);
    const mv = perto.map(l => /\b(\d{2})\/(\d{2})\/(\d{4})\b/.exec(l.t)).find(Boolean), venc = mv && iso(+mv[3], +mv[2], +mv[1]); if (!venc) return null;
    const re = new RegExp('^(?:\\d\\s+)?(\\d{2})\\/(\\d{2})\\s+(.+?)\\s+(?:(\\d{2})\\/(\\d{2})\\s+)?(' + DIN.replace('(?!\\s*\\S)', '(?=\\s|$)') + ')(?:\\s+([A-Z][A-Z. ]{2,18}?)\\s+(' + DIN.replace('(?!\\s*\\S)', '(?=\\s|$)') + '))?(?:\\s+[\\d.]+,\\d{2})?$');
    const out = []; let dentro = false, ant = null, solto = null;
    for (const p of pags) for (const [a, b] of [[-1e4, p.w / 2], [p.w / 2, 1e4]]) for (const l of linhasDe(p.itens, a, b)) {
      if (/detalhamento da fatura/.test(lim(l.t))) dentro = true; if (!dentro) continue;
      const m = re.exec(l.t);
      if (m) {
        const v = num(m[8] || m[6]), n = +m[4], tt = +m[5], parc = tt >= 2 && n >= 1 && n <= tt ? { n, total: tt } : null; if (!v) continue;
        const data = anoPor(+m[1], +m[2], venc, parc ? parc.n - 1 : 0), x = { data, valor: -v, desc: m[3].trim() + (m[4] && !parc ? ` ${m[4]}/${m[5]}` : '') };
        if (/^pagamento\b/i.test(x.desc)) { x.valor = Math.abs(v); x.desc = 'Pagamento de fatura'; } if (parc) x.parcela = parc; out.push(x); ant = x;
      } else if (/^iof\b/.test(lim(l.t)) && ant) { const d = l.itens.filter(k => ehDin(k.t))[0], v = d ? num(d.t) : solto; if (v) out.push({ data: ant.data, valor: -v, desc: 'IOF despesa no exterior' }); }
      solto = ehDin(l.t) ? num(l.t) : null;
    }
    const valor = (r) => { const l = ls.find(x => r.test(lim(x.t))); if (!l) return null; const d = new RegExp(r.source + '[^\\d]*([\\d.]+,\\d{2})').exec(lim(l.t)); return d ? num(d[1]) : null; };
    const br = valor(/total despesas\/debitos no brasil/), ext = valor(/total despesas\/debitos no exterior/), cred = valor(/total de creditos/);
    let dito = null; if (br != null) dito = N.arred(br + (ext || 0)); else dito = valor(/saldo desta fatura/);
    const lido = br != null ? N.arred(-N.soma(out.filter(x => x.valor < 0), x => x.valor)) : gastosDe(out);
    return { banco: 'santander', cartao: true, vence: venc, creditos: cred, lancamentos: out, confere: dito ? { ok: Math.abs(lido - dito) < 0.02, lido, dito } : null };
  }

  // ---------- Caixa, conta ----------
  function caixaConta(ls) {
    const NOMES = [['data', /^data mov/], ['doc', /^nr\.? ?doc/], ['hist', /^historico/], ['fav', /^favorecido/], ['cpf', /^cpf/], ['valor', /^valor$/], ['saldo', /^saldo$/]];
    let col = null, ult = null, antes = null, fim = null; const out = [];
    for (const l of ls) {
      const cab = NOMES.map(([n, re]) => [n, l.itens.find(i => re.test(lim(i.t)))]).filter(x => x[1]);
      if (cab.length >= 4 && cab.some(x => x[0] === 'valor')) { col = cab.map(([n, i]) => [n, i.x]); ult = null; continue; }
      if (/^saldo anterior/.test(lim(l.t))) { const d = l.itens.find(i => ehDin(i.t)); if (d && antes == null) antes = num(d.t); continue; }
      if (!col) continue;
      const c = {}; for (const i of l.itens) { const k = col.filter(x => x[1] <= i.x + 8).pop() || col[0]; c[k[0]] = c[k[0]] ? c[k[0]] + ' ' + i.t : i.t; }
      const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(c.data || ''), dia = m && iso(+m[3], +m[2], +m[1]), hist = (c.hist || '').trim();
      if (!dia) { if (ult && !c.valor && !c.saldo && !c.data && ult._y - l.y < 14 && l.pag === ult._p) { if (hist) ult.hist += ' ' + hist; if (c.fav) ult.fav += ' ' + c.fav; ult._y = l.y; } else ult = null; continue; }
      const s = num(c.saldo); if (isFinite(s) && (!fim || dia > fim.dia)) fim = { dia, s }; // a lista vem do mais novo para o mais antigo
      ult = null; const v = num(c.valor); if (/^saldo/.test(lim(hist)) || !v) continue;
      ult = { data: dia, valor: v, hist, fav: c.fav || '', _y: l.y, _p: l.pag }; out.push(ult);
    }
    out.forEach(x => { x.desc = (x.hist + ' ' + x.fav).trim() || 'Sem descrição'; });
    const t = N.arred((antes || 0) + N.soma(out, x => x.valor));
    return { banco: 'caixa', cartao: false, vazio: !!col && !out.length, lancamentos: out, confere: antes != null && fim ? { ok: Math.abs(t - fim.s) < 0.02, lido: t, dito: fim.s, saldo: true } : null };
  }

  // ---------- Outros bancos ----------
  function geral(ls, hoje) {
    const txt = lim(ls.map(l => l.t).join('\n').replace(/\n/g, ' ')), cartao = /fatura/.test(txt) && /(pagamento minimo|limite (total|de credito|disponivel)|total a pagar|total d(a|esta) fatura)/.test(txt);
    const datas = [...txt.matchAll(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/g)].map(m => iso(+m[3], +m[2], +m[1])).filter(d => d && d <= N.somaMes(hoje.slice(0, 7), 2) + '-28').sort();
    const mv = /vencimento\D{0,40}(\d{2})[/.-](\d{2})[/.-](\d{4})/.exec(txt), venc = cartao && mv ? iso(+mv[3], +mv[2], +mv[1]) : null, ref = venc || datas[datas.length - 1] || hoje;
    const dini = /^(\d{2})(?:[/.-](\d{2})(?:[/.-](\d{4}|\d{2}))?|\s+(?:de\s+)?([A-Za-zçÇ]{3,9})\.?(?:\s+(?:de\s+)?(\d{4}))?)(?=\s|$)/, achar = new RegExp(DIN.replace('(?!\\s*\\S)', '(?=\\s|$)'), 'g');
    let semSinal = 0, dia = null; const out = [];
    for (const l of ls) {
      let t = l.t, m = dini.exec(t), mm = m && (m[2] ? +m[2] : mesDe(m[4]));
      if (m && mm >= 1 && mm <= 12) { const a = m[3] || m[5]; dia = a ? iso(a.length === 2 ? 2000 + +a : +a, mm, +m[1]) : anoPor(+m[1], mm, ref); t = t.slice(m[0].length).trim(); } else if (!dia || cartao) continue;
      const vs = t.match(achar); if (!vs || !dia) continue;
      const desc = t.slice(0, t.indexOf(vs[0])).replace(/\s+R\$$/, '').replace(/\s+\d{6,}$/, '').trim(), k = lim(desc);
      if (desc.length < 3 || /^saldo|\bsaldo (do dia|anterior|final|total|disponivel)|^total\b|^limite|^vencimento|^subtotal/.test(k)) continue;
      let v = num(vs[0]); if (!v) continue;
      const marcado = /[-−–+]|[DC]$/.test(vs[0].trim());
      if (cartao) v = marcado && v < 0 ? Math.abs(v) : -Math.abs(v);
      else if (!marcado) { if (/enviad|debito|pagamento|\bpagto|compra|saque|tarifa|boleto|fatura|aplicacao|juros|\biof\b/.test(k)) v = -v; else if (!/recebid|credito|deposito|salario|resgate|estorno|rendimento/.test(k)) semSinal++; }
      if (cartao && /^pagamento/.test(k)) { out.push({ data: dia, valor: Math.abs(v), desc: 'Pagamento recebido' }); continue; }
      out.push({ data: dia, valor: N.arred(v), desc });
    }
    return { banco: '', cartao, vence: venc || undefined, lancamentos: out, confere: null, geral: true, semSinal };
  }

  // Última tentativa: data em qualquer lugar da linha, ou em uma linha só dela; descrição na linha do valor ou na de cima.
  function solta(ls, hoje) {
    const base = geral(ls, hoje), txt = lim(ls.map(l => l.t).join(' ')), cheias = [...txt.matchAll(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/g)].map(m => iso(+m[3], +m[2], +m[1])).filter(d => d && d <= N.somaMes(hoje.slice(0, 7), 2) + '-28').sort();
    const ref = base.vence || cheias[cheias.length - 1] || hoje, achar = new RegExp(DIN.replace('(?!\\s*\\S)', '(?=\\s|$)'), 'g');
    const data = /(?:^|\s)(\d{1,2})(?:[/.-](\d{2})(?:[/.-](\d{4}|\d{2}))?(?![\d,/])|\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s*(?:de\s+|\/)?(\d{4}))?)(?=\s|,|$)/i;
    let dia = null, antes = '', semSinal = 0; const out = [];
    for (const l of ls) {
      let t = l.t; const m = data.exec(t), mm = m && (m[2] ? +m[2] : mesDe(m[4]));
      if (m && mm >= 1 && mm <= 12 && +m[1] >= 1 && +m[1] <= 31) { const a = m[3] || m[5], d = a ? iso(a.length === 2 ? 2000 + +a : +a, mm, +m[1]) : anoPor(+m[1], mm, ref); if (d) { dia = d; t = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).trim(); } }
      const vs = t.match(achar), so = t.replace(achar, ' ').replace(/R\$/g, ' ').replace(/\s+/g, ' ').trim();
      if (!vs) { if (/[a-z]{3}/i.test(so)) antes = so; continue; }
      const desc = /[a-z]{3}/i.test(so) ? so : antes, k = lim(desc); antes = '';
      if (!dia || desc.length < 3 || /saldo|\btotal\b|limite|vencimento|minimo|agencia|periodo|rendimento liquido/.test(k)) continue;
      let v = num(vs[0]); if (!v) continue; const marcado = /[-−–+]|[DC]$/.test(vs[0].trim());
      if (base.cartao) v = /^pagamento/.test(k) || (marcado && v < 0) ? Math.abs(v) : -Math.abs(v);
      else if (!marcado) { if (/enviad|debito|pagamento|\bpagto|compra|saque|tarifa|boleto|fatura|aplicacao|juros|\biof\b/.test(k)) v = -v; else if (!/recebid|credito|deposito|salario|resgate|estorno|rendimento/.test(k)) semSinal++; }
      out.push({ data: dia, valor: N.arred(v), desc: base.cartao && /^pagamento/.test(k) ? 'Pagamento recebido' : desc });
    }
    return { ...base, lancamentos: out, semSinal };
  }
  // Retrato do formato, sem os dados: letras viram "a", números viram "9". Só ficam palavras comuns de extrato.
  const COMUNS = /^(mov|nr|doc|complemento|favorecido|cpf|cnpj|data|descricao|historico|lancamentos?|valor|saldo|documento|movimentac\w*|movimento|credito|debito|entradas?|saidas?|total|fatura|vencimento|pagamento|detalhamento|transacoes|transacao|compras?|parcelas?|parcela|pix|enviado|enviada|recebido|recebida|transferencia|extrato|conta|corrente|cartao|periodo|anterior|final|inicial|dia|do|da|de|em|a|e|no|r|us|rs|jan\w*|fev\w*|mar|marco|abr|abril|mai|maio|jun|junho|jul|julho|ago|agosto|set|setembro|out|outubro|nov|novembro|dez|dezembro|segunda|terca|quarta|quinta|sexta|sabado|domingo|feira|hoje|santander|nubank|nu|itau|bradesco|inter|caixa|brasil|c6|picpay|mercado|pago)$/;
  const retrato = (pags) => pags.slice(0, 4).map(p => `[página ${p.n}, largura ${Math.round(p.w)}]\n` + linhasDe(p.itens, -1e4, 1e4).slice(0, 70).map(l => Math.round(l.y) + ': ' + l.itens.map(i => `${Math.round(i.x)}|` + i.t.replace(/[A-Za-zÀ-ÿ]+|\d/g, w => /\d/.test(w) ? '9' : COMUNS.test(lim(w)) ? w : 'a'.repeat(Math.min(w.length, 6)))).join('  ')).join('\n')).join('\n\n');

  // pags: [{ n, w, itens: [{ x, y, w, t }] }]
  function interpretar(pags, hoje) {
    const ls = todas(pags), txt = lim(ls.map(l => l.t).join(' ')); let r = null;
    if (txt.length < 40) return { formato: 'pdf', semTexto: true, lancamentos: [], txt: '' };
    if (/total de (entradas|saidas)/.test(txt) && /\bnu (pagamentos|financeira)|nubank/.test(txt)) r = nubankConta(ls);
    else if (/\btransacoes de \d{2} [a-z]{3}\b/.test(txt) && /\bnu (pagamentos|financeira)|nubank/.test(txt)) r = nubankFatura(ls);
    else if (/data mov/.test(txt) && /nr\.? ?doc/.test(txt) && /historico/.test(txt)) r = caixaConta(ls);
    else if (/detalhamento da fatura/.test(txt)) r = santanderFatura(pags, ls);
    else if (/santander/.test(txt) && /movimento ?\(r\$\)/.test(txt)) r = santanderConta(ls);
    if (!r || (!r.lancamentos.length && !r.vazio)) { let g = geral(ls, hoje); if (!g.lancamentos.length) g = solta(ls, hoje); if (g.lancamentos.length) { r = g; if (/santander/.test(txt)) r.banco = 'santander'; else if (/nubank|nu pagamentos/.test(txt)) r.banco = 'nubank'; } else r = r || g; }
    r.lancamentos = r.lancamentos.filter(x => x.data && isFinite(x.valor) && x.valor).map(x => ({ data: x.data, valor: N.arred(x.valor), desc: x.desc.replace(/\s+/g, ' ').trim().slice(0, 160), extId: null, ...(x.parcela ? { parcela: x.parcela } : {}) }));
    return { formato: 'pdf', txt: '', ...r };
  }

  // ---------- Abrir o arquivo no navegador ----------
  let lib = null;
  async function abrir(bytes, senha) {
    if (!lib) { const base = new URL('vendor/', document.baseURI).href, l = await import(base + 'pdf.min.mjs'); l.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs'; lib = l; }
    const tarefa = lib.getDocument({ data: bytes.slice(), password: senha || undefined, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    try {
      const doc = await tarefa.promise, pags = [];
      if (doc.numPages > 150) throw new Error('Este PDF tem páginas demais para um extrato.');
      for (let n = 1; n <= doc.numPages; n++) {
        const p = await doc.getPage(n), vp = p.getViewport({ scale: 1 }), m = vp.transform, k = 595 / Math.min(vp.width, vp.height), c = await p.getTextContent(); // já desvira página girada e iguala o tamanho
        pags.push({ n, w: vp.width * k, itens: c.items.filter(i => i.str).map(i => { const [, , , , x, y] = i.transform; return { x: (m[0] * x + m[2] * y + m[4]) * k, y: (vp.height - (m[1] * x + m[3] * y + m[5])) * k, w: i.width * k * (p.userUnit || 1), t: i.str }; }) }); p.cleanup();
      }
      return pags;
    } catch (x) { if (x && x.name === 'PasswordException') { const y = new Error('senha'); y.senha = senha ? 'errada' : 'falta'; throw y; } throw x; }
    finally { tarefa.destroy(); }
  }
  return { interpretar, abrir, retrato };
});
