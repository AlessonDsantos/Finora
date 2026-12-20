/* Onde os dados ficam guardados: neste navegador ou no Firebase.
   "geral" = contas, recorrentes, regras e ajustes. Lançamentos ficam separados por mês. */
(function () {
  'use strict';
  const vazio = () => ({ versao: 1, contas: [], recorrentes: [], parcelamentos: [], regras: [], categorias: [], naoRecorrentes: [], compromissos: [], baixas: {}, limites: {}, reserva: {}, conexoes: [], titulares: [], config: { nome: '', renda: 0, modoCartao: 'compra' } });
  const completar = (g) => { const v = vazio(); g = g || {}; return { ...v, ...g, config: { ...v.config, ...(g.config || {}) } }; };

  function local() {
    const K = 'financas-v1';
    let d = { geral: vazio(), tx: {} };
    const gravar = () => localStorage.setItem(K, JSON.stringify(d));
    return {
      tipo: 'local',
      iniciar(avisar) {
        try { const s = JSON.parse(localStorage.getItem(K)); if (s && s.geral) d = { geral: completar(s.geral), tx: s.tx || {} }; } catch (e) { /* começa vazio */ }
        avisar({ ...d.geral, tx: Object.values(d.tx) }, true);
      },
      async geral(g) { d.geral = g; gravar(); },
      async salvar(l) { l.forEach(t => { d.tx[t.id] = t; }); gravar(); },
      async apagar(l) { l.forEach(t => { delete d.tx[t.id]; }); gravar(); },
      async limpar() { d = { geral: vazio(), tx: {} }; gravar(); },
      parar() {}
    };
  }
  const memoria = () => ({ tipo: 'exemplo', iniciar() {}, async geral() {}, async salvar() {}, async apagar() {}, async limpar() {}, parar() {} });

  function nuvem(db, uid, aoFalhar) {
    const raiz = db.collection('usuarios').doc(uid), cMeses = raiz.collection('meses'), dGeral = raiz.collection('dados').doc('geral');
    let g = null, meses = null, doServidor = { g: false, m: false }, soltar = [];
    const porMes = (l) => l.reduce((m, t) => { const k = t.data.slice(0, 7); (m.get(k) || m.set(k, []).get(k)).push(t); return m; }, new Map());
    return {
      tipo: 'nuvem',
      iniciar(avisar) {
        const manda = () => { if (g && meses) avisar({ ...g, tx: Object.values(meses).flatMap(m => Object.values(m).map(s => JSON.parse(s))) }, doServidor.g && doServidor.m); };
        soltar = [
          dGeral.onSnapshot({ includeMetadataChanges: true }, s => { g = completar(s.exists ? JSON.parse(s.data().json) : null); doServidor.g = !s.metadata.fromCache; manda(); }, aoFalhar),
          cMeses.onSnapshot({ includeMetadataChanges: true }, s => { meses = meses || {}; s.docChanges().forEach(c => { if (c.type === 'removed') delete meses[c.doc.id]; else meses[c.doc.id] = c.doc.data().tx || {}; }); doServidor.m = !s.metadata.fromCache; manda(); }, aoFalhar)
        ];
      },
      // O servidor procura por temPush para saber quem quer avisos
      ligarPush(aparelho, sub) { return raiz.set({ temPush: true, push: { [aparelho]: JSON.stringify(sub) } }, { merge: true }); },
      desligarPush(aparelho) { return raiz.set({ push: { [aparelho]: firebase.firestore.FieldValue.delete() } }, { merge: true }); },
      geral(x) { return dGeral.set({ json: JSON.stringify(x) }); },
      async salvar(l) {
        const b = db.batch();
        for (const [m, ts] of porMes(l)) b.set(cMeses.doc(m), { tx: Object.fromEntries(ts.map(t => [t.id, JSON.stringify(t)])) }, { merge: true });
        await b.commit();
      },
      async apagar(l) {
        const b = db.batch(), del = firebase.firestore.FieldValue.delete();
        for (const [m, ts] of porMes(l)) b.set(cMeses.doc(m), { tx: Object.fromEntries(ts.map(t => [t.id, del])) }, { merge: true });
        await b.commit();
      },
      async limpar() {
        const s = await cMeses.get(), b = db.batch();
        s.forEach(d => b.delete(d.ref)); b.delete(dGeral); await b.commit();
      },
      parar() { soltar.forEach(f => f()); }
    };
  }
  window.Dados = { vazio, completar, local, memoria, nuvem };

  // ---------- Dados de exemplo ----------
  window.gerarExemplo = function (hoje) {
    const N = window.Nucleo, S = completar({}); S.tx = [];
    let semente = 7; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    S.contas = [
      { id: 'nu', nome: 'Nubank conta', banco: 'Nubank', tipo: 'banco', saldo: 412.37 },
      { id: 'nuc', nome: 'Nubank cartão', banco: 'Nubank', tipo: 'cartao', fecha: 3, vence: 10 },
      { id: 'sa', nome: 'Santander conta', banco: 'Santander', tipo: 'banco', saldo: 96.1 },
      { id: 'sac', nome: 'Santander cartão', banco: 'Santander', tipo: 'cartao', fecha: 25, vence: 5 }
    ];
    S.titulares = [{ id: 'p1', nome: 'Rafael Moura' }, { id: 'p2', nome: 'Luana Moura' }];
    S.contas.forEach(c => { c.titular = c.banco === 'Santander' ? 'p1' : 'p2'; });
    let i = 0; const mh = hoje.slice(0, 7);
    const p = (conta, mes, dia, valor, desc, x) => {
      const data = mes + '-' + String(Math.min(dia, N.diasNoMes(mes))).padStart(2, '0');
      if (data > hoje) return;
      const t = { id: 'ex' + (++i), conta, data, valor: N.arred(valor), desc, origem: 'ofx', ...x };
      const c = S.contas.find(k => k.id === conta);
      if (c.tipo === 'cartao' && !t.mesFatura) t.mesFatura = N.mesDaFatura(data, c);
      t.categoria = N.classificar(S, t, c); S.tx.push(t);
    };
    for (let k = 5; k >= 0; k--) {
      const m = N.somaMes(mh, -k);
      p('sa', m, 5, 3850, 'CREDITO DE SALARIO EMPRESA');
      p('nu', m, 7, -150, 'Aplicação RDB');
      p('nu', m, 6, 2100, 'SALARIO LOJA CENTRO');
      p('sa', m, 5, -500, 'PIX ENVIADO LUANA MOURA'); p('nu', m, 5, 500, 'Transferência recebida pelo Pix - Rafael Moura');
      p('sa', m, 8, -1150, 'ALUGUEL IMOBILIARIA CENTRAL'); p('sa', m, 12, -(138 + rnd() * 50), 'ENEL DISTRIBUICAO SP'); p('nu', m, 15, -99.9, 'VIVO FIBRA INTERNET');
      p('nuc', m, 8, k > 1 ? -44.9 : -59.9, 'NETFLIX.COM'); p('nuc', m, 14, -23.9, 'SPOTIFY BR'); p('sac', m, 2, -19.9, 'AMAZON PRIME BR'); p('sac', m, 17, -34.9, 'GOOGLE ONE');
      p('nuc', m, 10, -119.9, 'SMART FIT ACADEMIA');
      for (let q = 0; q < 4; q++) p('sac', m, 3 + q * 7, -(95 + rnd() * 110), 'SUPERMERCADO BAIRRO');
      for (let q = 0; q < (k ? 5 : 9); q++) p('nuc', m, 2 + Math.floor(q * (k ? 5.5 : 2)), -(32 + rnd() * 42), 'IFOOD *RESTAURANTE');
      for (let q = 0; q < 9; q++) p('nuc', m, 1 + q * 3, -(9 + rnd() * 18), q % 3 ? 'UBER *TRIP' : 'PADARIA PAO QUENTE');
      p('sac', m, 11, -(150 + rnd() * 60), 'AUTO POSTO IPIRANGA'); p('nuc', m, 20, -(40 + rnd() * 50), 'DROGARIA SAO PAULO');
      p('nu', m, 22, -80, 'Transferência enviada pelo Pix - Marcos Lima'); p('nu', m, 10, -900, 'Pagamento de fatura'); p('nuc', m, 10, 900, 'Pagamento recebido');
    }
    const parc = (conta, nome, v, total, ini) => { for (let n = 1; n <= total; n++) { const m = N.somaMes(mh, ini + n - 1); if (m <= mh) p(conta, m, 4, -v, `${nome} - Parcela ${n}/${total}`, { mesFatura: m }); } };
    parc('nuc', 'MAGAZINE LUIZA CELULAR', 189.9, 10, -7); parc('sac', 'CASAS BAHIA GELADEIRA', 245.5, 12, -4); parc('nuc', 'KABUM MONITOR', 98.3, 6, -1);
    S.tx.filter(t => t.parcela === undefined).forEach(t => { const q = N.lerParcela(t.desc); if (q) t.parcela = q; });
    N.marcarTransferencias(S);
    S.recorrentes = N.sugerirRecorrentes(S, hoje).slice(0, 6).map((r, n) => ({ id: 'r' + n, titular: r.titular, nome: r.nome, valor: r.valor, dia: r.dia, tipo: r.tipo, categoria: r.categoria, chave: r.chave }));
    S.limites = { delivery: 300, mercado: 550, transporte: 400 }; S.config.teto = 4000; S.reserva = { meta: 5000, base: 1200, desde: N.somaMes(mh, -5) + '-01' };
    return S;
  };
})();
