(function () {
  'use strict';
  const N = window.Nucleo, D = window.Dados;
  const $ = (s, r) => (r || document).querySelector(s);
  const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hojeStr = () => new Date().toLocaleDateString('en-CA');
  let hoje = hojeStr();
  const ui = { tela: 'inicio', mes: hoje.slice(0, 7), busca: '', cat: '', conta: '', limite: 80, oculto: false, sinc: false, pessoa: '', grupo: '' };
  try { ui.oculto = localStorage.getItem('financas-oculto') === '1'; ui.pessoa = localStorage.getItem('financas-pessoa') || ''; } catch (x) { /* sem armazenamento */ }
  let V = null; // o que está na tela: a casa toda ou uma pessoa
  let S = null, loja = null, usuario = null, antesExemplo = null, sincAuto = false, pendenteImp = null, pendenteCon = null;

  const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const R = (v) => ui.oculto ? 'R$ ••••' : fmt.format(v || 0);
  const diaCurto = (d) => d.slice(8) + '/' + d.slice(5, 7);
  const mesCurto = (m) => { const n = N.nomeMes(m).slice(0, 3); return n + '/' + m.slice(2, 4); };
  const maius = (s) => s[0].toUpperCase() + s.slice(1);
  const contaDe = (id) => S.contas.find(c => c.id === id);
  const cor = (g) => `var(--${g})`;

  const IC = {
    inicio: '<path d="M4 6h16M4 12h9M13 18h7"/>', gastos: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    compromissos: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>', futuro: '<path d="M4 19V9M10 19V5M16 19v-6M22 19H2"/>',
    ajustes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    esq: '<path d="M15 5l-7 7 7 7"/>', baixo: '<path d="M6 9l6 6 6-6"/>', dir: '<path d="M9 5l7 7-7 7"/>', olho: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    olhoN: '<path d="M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.7M6.500 6.500A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4.500-1.100"/>',
    sinc: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  Object.assign(IC, {
    moradia: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', contas: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', emprestimo: '<path d="M3 9l9-5 9 5zM5 20h14M6 12v5M10 12v5M14 12v5M18 12v5"/>', seguros: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/>',
    assinaturas: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>', mercado: '<path d="M3 4h3l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.500"/><circle cx="17" cy="19" r="1.500"/>', delivery: '<path d="M6 8h12l1 13H5zM9 8a3 3 0 0 1 6 0M9 13a3 3 0 0 0 6 0"/>', restaurante: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1-4 5-4 9h4"/>',
   
    transporte: '<path d="M4 16v-4l2-6h12l2 6v4zM4 12h16M6 16v3M18 16v3"/>', compras: '<path d="M5 7h14l-1 14H6zM9 10V6a3 3 0 0 1 6 0v4"/>', saude: '<path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z"/>', educacao: '<path d="M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14"/>',
    lazer: '<path d="M7 7h10a5 5 0 0 1 4 8c-1 3-3 3-5 1l-1-1H9l-1 1c-2 2-4 2-5-1a5 5 0 0 1 4-8zM8 10v3M6.500 11.500h3M16 11.500h.01"/>', pessoas: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>', doacoes: '<path d="M4 9h16v4H4zM6 13v8h12v-8M12 9v12M12 9C8 9 7 4 10 4c2 0 2 5 2 5s0-5 2-5c3 0 2 5-2 5"/>',
    saque: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.500"/>', tarifas: '<path d="M6 18L18 6"/><circle cx="7.500" cy="7.500" r="2.500"/><circle cx="16.500" cy="16.500" r="2.500"/>', outros: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.400-1 .900-1 1.700M12 17h.01"/>',
    salario: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>', estorno: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10H8"/>', fatura: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>', transferencia: '<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>', guardado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', etiqueta: '<path d="M4 4h8l8 8-8 8-8-8zM8 8h.01"/>'
  });
  IC.entradas = IC.salario;
  // A marca: três barras que diminuem, como o dinheiro do mês, formando um F
  const MARCA = '<span class="marca"><svg class="simbolo" viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="3" width="26" height="7" rx="2" fill="#f3f8f5"/><rect x="3" y="12.500" width="17" height="7" rx="2" fill="#63cda6"/><rect x="3" y="22" width="8" height="7" rx="2" fill="#f0bc4e"/></svg>Finora</span>';
  const corCat = (c) => c.grupo === 'entrada' ? 'var(--bom)' : N.GRUPOS[c.grupo] ? `var(--${c.grupo})` : 'var(--borda)';
  // O que entra na categoria: balão ao passar o mouse ou navegar pelo teclado; no celular, ao tocar nela
  const entra = (id) => N.ENTRA[id] || '', dica = (id) => entra(id) ? `data-dica="${e(entra(id))}" aria-description="${e(entra(id))}"` : '';
  const chip = (t) => { const c = N.categoria(S, t.categoria); return `<span class="chip" style="--cor:${t.parcela && t.parcela.total > 1 ? 'var(--parcelas)' : corCat(c)}">${ic(IC[c.id] ? c.id : 'etiqueta')}</span>`; };
  const ic = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

  // ---------- Recado, janela e gravação ----------
  let tRecado;
  function recado(t) { const r = $('#recado'); r.textContent = t; r.classList.add('ve'); clearTimeout(tRecado); tRecado = setTimeout(() => r.classList.remove('ve'), 4500); }
  function abrir(titulo, html) {
    const j = $('#janela');
    j.innerHTML = `<div class="cab"><h2 id="janela-titulo">${e(titulo)}</h2><button class="icone" data-acao="fechar" aria-label="Fechar">${ic('x')}</button></div><div class="miolo">${html}</div>`;
    if (!j.open) j.showModal();
    j.scrollTop = 0;
  }
  const fechar = () => { const j = $('#janela'); if (j.open) j.close(); };
  const geral = () => { const { tx, ...g } = S; return g; };
  const falhou = (x) => { console.error(x); recado('Não consegui salvar: ' + (x.code === 'permission-denied' ? 'as regras do Firestore bloquearam (veja o guia).' : x.message)); };
  const salvarGeral = () => loja.geral(geral()).catch(falhou);
  const salvarTx = (l) => l.length ? loja.salvar(l).catch(falhou) : null;
  const apagarTx = (l) => l.length ? loja.apagar(l).catch(falhou) : null;

  // ---------- Pessoas ----------
  const CORES = ['#31609f', '#8b4583', '#14707f', '#8a5a12'];
  const avatar = (id, x) => { const i = S.titulares.findIndex(t => t.id === id); return i < 0 ? '' : `<span class="av ${x || ''}" style="background:${CORES[i % 4]}" aria-hidden="true">${e(N.primeiroNome(S.titulares[i])[0])}</span>`; };
  const nomeP = (id) => N.primeiroNome(S.titulares.find(t => t.id === id));
  const varias = () => S.titulares.length > 1;
  const comNome = (frase) => V.pessoa ? `${e(nomeP(V.pessoa))}, ${(frase[0].toLowerCase() + frase.slice(1)).replace('até agora,', 'até agora')}` : frase;
  const opPessoa = (sel) => `<option value="">Da casa, sem pessoa definida</option>${S.titulares.map(t => `<option value="${e(t.id)}" ${t.id === sel ? 'selected' : ''}>${e(t.nome)}</option>`).join('')}`;
  const campoPessoa = (sel, r) => varias() ? `<label>${r || 'De quem é?'}<select name="titular">${opPessoa(sel)}</select></label>` : '';
  function seletor() {
    if (!varias()) return '';
    if (S.titulares.length > 3) return `<label class="pessoa-sel"><span class="so-leitor">Ver dados de</span><select id="f-pessoa"><option value="">Todos</option>${S.titulares.map(t => `<option value="${e(t.id)}" ${V.pessoa === t.id ? 'selected' : ''}>${e(N.primeiroNome(t))}</option>`).join('')}</select></label>`;
    const b = (id, av, n) => `<button data-acao="pessoa" data-id="${e(id)}" aria-pressed="${(V.pessoa || '') === id}">${av}<span>${e(n)}</span></button>`;
    return `<div class="pessoas" role="group" aria-label="Ver dados de">${b('', `<span class="duo">${S.titulares.map(t => avatar(t.id)).join('')}</span>`, 'Todos')}${S.titulares.map(t => b(t.id, avatar(t.id), N.primeiroNome(t))).join('')}</div>`;
  }

  // ---------- Telas ----------
  function menu() {
    const l = [['inicio', 'Início'], ['gastos', 'Gastos'], ['compromissos', 'Compromissos'], ['futuro', 'Futuro'], ['ajustes', 'Ajustes']];
    $('#menu').innerHTML = MARCA + l.map(([i, n]) => `<button data-acao="ir" data-tela="${i}" ${i === 'ajustes' ? 'class="fim"' : ''} ${ui.tela === i ? 'aria-current="page"' : ''}>${ic(i)}<span>${n}</span></button>`).join('') + (usuario ? `<div class="quem" title="${e(usuario.email)}">${e(usuario.email)}</div>` : '');
  }
  function topo(comMes) {
    const olho = `<button class="icone" data-acao="olho" aria-label="${ui.oculto ? 'Mostrar' : 'Esconder'} valores" title="${ui.oculto ? 'Mostrar' : 'Esconder'} valores">${ic(ui.oculto ? 'olhoN' : 'olho')}</button>`;
    const sinc = S.conexoes.length ? `<button class="icone ${ui.sinc ? 'girando' : ''}" data-acao="sincronizar" aria-label="Buscar lançamentos do banco" title="Buscar lançamentos do banco" ${ui.sinc ? 'disabled' : ''}>${ic('sinc')}</button>` : '';
    return `<div class="topo"><div class="mes">${comMes ? `<button class="icone" data-acao="mes" data-n="-1" aria-label="Mês anterior">${ic('esq')}</button><b>${maius(N.nomeMes(ui.mes))}</b><button class="icone" data-acao="mes" data-n="1" aria-label="Próximo mês" ${ui.mes >= hoje.slice(0, 7) ? 'disabled' : ''}>${ic('dir')}</button>` : ''}</div>${ui.tela === 'ajustes' ? '' : seletor()}${sinc}${olho}</div>`;
  }
  function avisos() {
    let h = '';
    if (loja.tipo === 'exemplo') h += `<div class="faixa"><span><b>Dados de exemplo.</b> Nada aqui é seu e nada será salvo.</span><button class="bt" data-acao="sair-exemplo">Sair do exemplo</button></div>`;
    else if (loja.tipo === 'local' && S.tx.length) h += `<div class="faixa pequena"><span>Os dados estão só neste navegador. Para usar no celular também, configure o Firebase.</span></div>`;
    for (const c of S.conexoes) {
      if (c.erro) h += `<div class="faixa mal"><span><b>${e(c.banco)} parou de atualizar.</b> ${e(c.erro)}</span><button class="bt" data-acao="ir" data-tela="ajustes">Ver conexão</button></div>`;
      else if (c.venceEm && (Date.parse(c.venceEm) - Date.now()) / 864e5 < 15) h += `<div class="faixa"><span>A autorização do ${e(c.banco)} vence em ${diaCurto(c.venceEm)}. Renove no Meu Pluggy para não parar.</span></div>`;
    }
    const soltas = V.pessoa && ui.tela !== 'ajustes' ? S.contas.filter(c => !N.donoDaConta(S, c.id) && S.tx.some(t => t.conta === c.id)) : [];
    if (soltas.length) h += `<div class="faixa"><span>${soltas.length > 1 ? `${soltas.length} contas não têm` : `${e(soltas[0].nome)} não tem`} pessoa definida e só ${soltas.length > 1 ? 'aparecem' : 'aparece'} em Todos.</span><button class="bt" data-acao="conta" data-id="${e(soltas[0].id)}">Definir pessoa</button></div>`;
    $('#avisos').innerHTML = h;
  }
  function desenhar() {
    if (!S) return;
    hoje = hojeStr();
    if (ui.pessoa && !(varias() && S.titulares.some(t => t.id === ui.pessoa))) ui.pessoa = '';
    V = ui.pessoa ? N.visao(S, ui.pessoa) : S;
    document.body.classList.remove('sem-menu'); $('#menu').hidden = false; $('#mais').hidden = false;
    menu(); avisos();
    $('#tela').innerHTML = { inicio, gastos, compromissos, futuro, ajustes }[ui.tela]();
  }

  // Cada parte do mês em uma linha que abre e mostra do que é feita
  const EXPLICA = {
    entrou: 'Salário, Pix recebidos e outras entradas. O que passa de uma conta da casa para outra não conta.',
    fixas: 'Vêm das categorias Moradia, Água/luz/internet, Empréstimos e Seguros/impostos, e do que você confirmou como conta fixa em Compromissos.',
    parcelas: 'Compras parceladas no cartão de crédito. Aqui entra só a parcela cobrada neste mês.',
    assinaturas: 'Streaming, academia e outros serviços que cobram todo mês.',
    dia: 'Tudo que não é conta fixa, parcela ou assinatura: compras à vista no cartão, débito, Pix e dinheiro.'
  };
  function fluxo(r, tinha, res) {
    const G = N.GRUPOS, C = N.composicao(V, ui.mes), positivo = res >= 0, guardou = Math.max(0, r.guardado), trocas = Object.entries(r.entre).filter(x => x[1]);
    const base = Math.max(tinha, r.saiu + r.enviado + guardou) || 1, pc = (v) => (Math.max(0, v) / base * 100).toFixed(2) + '%', doTotal = (v) => tinha > 0 ? Math.round(v / tinha * 100) + '% da renda' : '';
    const nomes = (l) => l.slice(0, 2).map(x => x.nome).join(', ') + (l.length > 2 ? ` e mais ${l.length - 2}` : '');
    const linha = (g, nome, v, sinal) => {
      const l = C[g], ab = ui.grupo === g && l.length > 0;
      return `<li><button class="gr" data-acao="grupo" data-g="${g}" aria-expanded="${ab}" ${l.length ? '' : 'disabled'}><i class="pt" style="--cor:${g === 'entrou' ? 'var(--renda)' : cor(g)}"></i><span class="tx"><b>${nome}</b><small>${l.length ? e(nomes(l)) : 'Nada neste mês'}</small></span><span class="vl"><b class="v">${sinal && v > 0 ? '− ' : ''}${R(Math.abs(v))}</b><small>${g === 'entrou' ? '' : doTotal(v)}</small></span>${ic('baixo')}</button>${ab ? `<div class="dentro"><p class="fraca pequena">${EXPLICA[g]}</p><ul>${l.slice(0, 12).map(x => `<li>${x.categoria ? `<button data-acao="ver-cat" data-cat="${e(x.categoria)}">` : '<div>'}<span>${e(x.nome)}${x.parcela ? ` <small class="fraca">${x.parcela.n} de ${x.parcela.total}, ${e(contaCurta(contaDe(x.conta)))}</small>` : x.vezes > 1 ? ` <small class="fraca">${x.vezes} lançamentos</small>` : ''}</span><span class="v">${R(x.valor)}</span>${x.categoria ? '</button>' : '</div>'}</li>`).join('')}</ul>${l.length > 12 ? `<p class="fraca pequena">E mais ${l.length - 12}, em Gastos.</p>` : ''}${g === 'dia' ? '<p class="fraca pequena">Toque em uma categoria para ver os lançamentos.</p>' : g === 'entrou' ? '' : '<button class="texto" data-acao="ir" data-tela="compromissos">Abrir Compromissos</button>'}</div>` : ''}</li>`;
    };
    const simples = (nome, sub, v, c, sinal) => `<li><div class="gr"><i class="pt" style="--cor:${c}"></i><span class="tx"><b>${nome}</b><small>${sub}</small></span><span class="vl"><b class="v">${sinal}${R(Math.abs(v))}</b></span></div></li>`;
    const fatia = (v, c) => v > 0 ? `<i style="--larg:${pc(v)};--cor:${c}"></i>` : '';
    return `<section class="folha fluxo"><h2>Para onde foi o dinheiro</h2>
      <div class="pilha-barra" aria-hidden="true"><div>${Object.keys(G).map(g => fatia(r.grupos[g], cor(g))).join('')}${fatia(r.enviado, 'var(--renda)')}${fatia(guardou, 'var(--ouro)')}${positivo ? fatia(res, 'var(--bom)') : ''}</div>${positivo ? '' : `<span style="left:${pc(tinha)}"></span>`}</div>
      ${positivo ? '' : '<p class="pequena fraca">O traço marca onde acabou o que entrou.</p>'}
      <ul class="grupos">${linha('entrou', 'Entrou', r.entrou)}${trocas.filter(x => x[1] > 0).map(([id, v]) => simples('De ' + e(nomeP(id)), 'Pix entre vocês', v, 'var(--renda)', '')).join('')}
      ${Object.keys(G).map(g => linha(g, G[g], r.grupos[g], true)).join('')}${trocas.filter(x => x[1] < 0).map(([id, v]) => simples('Para ' + e(nomeP(id)), 'Pix entre vocês', v, 'var(--renda)', '− ')).join('')}${guardou ? simples('Guardado', 'Foi para a reserva, não é gasto', guardou, 'var(--ouro)', '− ') : ''}</ul>
      <div class="fim"><b>${positivo ? 'Sobra' : 'Falta'}</b><b class="v ${positivo ? 'bom' : 'ruim'}">${R(Math.abs(res))}</b></div>${S.config.modoCartao === 'fatura' ? '<p class="pequena fraca">Compras do cartão contam no mês da fatura.</p>' : ''}</section>`;
  }
  const corNivel = (x) => x.nivel === 100 ? 'var(--ruim)' : x.nivel === 80 ? 'var(--assinaturas)' : 'var(--dia)';
  const falta = (x) => x.gasto > x.limite ? `Passou ${R(x.gasto - x.limite)}` : x.gasto === x.limite ? 'Chegou no limite' : `Restam ${R(x.limite - x.gasto)}`;
  function blocoLimites() {
    const l = N.limitesDoMes(S, ui.mes);
    return `<section class="folha depois"><h2>Teto e limites do mês</h2>${l.length ? `<div class="barras">${l.map(x => `<button class="barra ${x.id === 'teto' ? 'teto' : ''}" ${x.id === 'teto' ? 'data-acao="ir" data-tela="gastos"' : `${dica(x.id.slice(4))} data-acao="ver-cat" data-cat="${e(x.id.slice(4))}"`}><b>${e(x.nome)}</b><span>${R(x.gasto)} de ${R(x.limite)}</span><span class="t"><i style="--larg:${Math.min(100, x.uso * 100)}%;--cor:${corNivel(x)}"></i></span><small class="${x.nivel === 100 ? 'ruim' : x.nivel ? 'aviso' : 'fraca'}">${Math.round(x.uso * 100)}% usado</small><small class="${x.nivel === 100 ? 'ruim' : x.nivel ? 'aviso' : 'fraca'}">${falta(x)}</small></button>`).join('')}</div>` : '<p class="fraca pequena">Defina um teto para o mês todo e limites para as categorias que mais pesam. O app avisa quando chegar perto.</p>'}<button class="texto" data-acao="limites">${l.length ? 'Mudar teto e limites' : 'Definir teto e limites'}</button></section>`;
  }
  function blocoReserva() {
    const v = N.reserva(S, ui.mes);
    if (!v.definida) return '<section class="folha depois"><h2>Reserva</h2><p class="fraca pequena">Acompanhe quanto você já guardou e quanto falta para a sua meta.</p><button class="texto" data-acao="reserva">Criar reserva</button></section>';
    const u = v.meta ? v.total / v.meta : 0;
    return `<section class="folha depois reserva"><h2>Reserva</h2><strong>${R(v.total)}</strong>${v.meta ? `<div class="barra"><span class="t"><i style="--larg:${Math.min(100, u * 100)}%;--cor:var(--bom)"></i></span><small class="fraca">${Math.floor(u * 100)}% da meta</small><small class="fraca">${v.total >= v.meta ? 'Meta alcançada' : 'Faltam ' + R(v.meta - v.total)}</small></div>` : ''}<p class="pequena ${v.noMes > 0 ? 'bom' : 'fraca'}">${v.noMes > 0 ? `${R(v.noMes)} guardados neste mês` : v.noMes < 0 ? `${R(-v.noMes)} retirados neste mês` : 'Nada guardado neste mês ainda'}</p><div class="linha-bt"><button class="bt" data-acao="guardar">Guardar ou retirar</button><button class="texto" data-acao="reserva">Ajustar</button></div></section>`;
  }

  // A conta do "Ainda dá para gastar", linha por linha
  const contaAberta = (p) => `<details class="conta"><summary>Ver a conta</summary><dl><div><dt>Renda do mês</dt><dd>${R(p.renda)}</dd></div><div><dt>Já saiu</dt><dd>− ${R(p.saiu)}</dd></div>${p.guardado ? `<div><dt>Guardado</dt><dd>− ${R(p.guardado)}</dd></div>` : ''}${p.trocas ? `<div><dt>${p.trocas > 0 ? 'Recebido de quem mora com você' : 'Enviado a quem mora com você'}</dt><dd>${p.trocas > 0 ? '+' : '−'} ${R(Math.abs(p.trocas))}</dd></div>` : ''}<div><dt>Falta pagar</dt><dd>− ${R(p.falta)}</dd></div><div class="total"><dt>${p.valor >= 0 ? 'Dá para gastar' : 'Passou'}</dt><dd>${R(Math.abs(p.valor))}</dd></div></dl><button class="texto" data-acao="renda">${V.config.renda || S.titulares.some(t => +t.renda > 0) ? 'Mudar a renda' : 'A renda é a média dos últimos meses. Informar a certa'}</button></details>`;
  const prazo = (x) => `<small class="${x.quando < hoje ? 'aviso' : ''}">${x.quando < hoje ? 'Era dia ' : x.adiada ? 'Ficou para ' : 'Dia '}${diaCurto(x.quando)}</small>`;
  const botoesConta = (x) => `<span class="responder"><button class="texto" data-acao="paguei" data-k="${e(x.k)}" aria-label="Já paguei ${e(x.nome)}">Já paguei</button>${x.perguntar && x.quando <= hoje ? `<button class="texto" data-acao="nao-paguei" data-k="${e(x.k)}" aria-label="Ainda não paguei ${e(x.nome)}">Ainda não</button>` : ''}${x.ref.auto ? `<button class="texto" data-acao="apagar-rec" data-id="${e(x.ref.id)}" aria-label="${e(x.nome)} não se repete">Não se repete</button>` : ''}</span>`;
  const temCompromisso = () => S.compromissos.length || S.recorrentes.length || S.parcelamentos.length;
  function inicio() {
    if (!S.tx.length && !temCompromisso()) return vindaVazia();
    const r = N.resumo(V, ui.mes), atual = ui.mes === hoje.slice(0, 7), G = N.GRUPOS, tinha = N.arred(r.entrou + r.recebido);
    const trocas = Object.entries(r.entre).filter(x => x[1]);
    const res = N.arred(r.resultado - Math.max(0, r.guardado)), positivo = res >= 0;
    const nomeM = N.nomeMes(ui.mes).split(' ')[0];
    const frase = atual
      ? (tinha === 0 ? `Nenhuma entrada em ${nomeM} até agora` : positivo ? `Até agora, sobram ${R(res)} em ${nomeM}` : `Em ${nomeM}, já saíram ${R(-res)} a mais do que entrou`)
      : (positivo ? `Em ${nomeM}, sobraram ${R(res)}` : `Em ${nomeM}, faltaram ${R(-res)}`);
    const motivos = N.diagnostico(V, ui.mes, hoje, R).slice(0, 5);
    const maior = Object.entries(G).sort((a, b) => r.grupos[b[0]] - r.grupos[a[0]])[0];
    const esq = `${fluxo(r, tinha, res)}
      <section class="folha motivo"><h2>Por que ${positivo && !atual ? 'sobrou só isso' : 'não sobra'}</h2>${motivos.length ? `<ul class="motivos">${motivos.map(m => `<li class="${m.tipo}">${e(m.txt)}${m.cat ? `<button class="texto" data-acao="ver-cat" data-cat="${e(m.cat)}">Ver lançamentos</button>` : ''}</li>`).join('')}</ul>` : '<p class="fraca">Nada fora do normal neste mês. Com mais meses de lançamentos, a comparação fica melhor.</p>'}<div class="mais-analise"><button class="bt" data-acao="analise">Ver onde dá para economizar</button><button class="bt" data-acao="resumo-semana">Resumo da semana</button></div></section>`;
    let dir = '', lado = `<div class="lado par-n"><div><p>Entrou</p><b>${R(r.entrou)}</b></div><div><p>Saiu</p><b>${R(r.saiu)}</b></div>${trocas.map(([id, v]) => `<div><p>${v > 0 ? 'De' : 'Para'} ${e(nomeP(id))}</p><b>${R(Math.abs(v))}</b></div>`).join('')}${r.guardado > 0 ? `<div><p>Guardado</p><b>${R(r.guardado)}</b></div>` : ''}</div>`;
    if (!V.pessoa) dir += blocoLimites();
    if (atual) {
      const p = N.podeGastar(V, hoje), v = N.aVencer(V, hoje), TIPO = { fixas: 'Conta fixa', assinaturas: 'Assinatura', parcelas: 'Parcela', avulsa: 'Conta a pagar' };
      lado = `<div class="lado">${p.temRenda ? (p.valor > 0 ? `<p>Ainda dá para gastar</p><strong>${R(p.valor)}</strong><p>São ${R(p.porDia)} por dia até o fim do mês, já separando ${p.falta ? `os ${R(p.falta)} que falta pagar` : 'as contas do mês'}.</p>` : `<p>O mês já passou do que entra em</p><strong>${R(-p.valor)}</strong><p>A conta inclui o que ainda falta pagar. Cada gasto novo aumenta a falta.</p>`) : '<p>Informe sua renda mensal para saber quanto ainda dá para gastar.</p>'}${p.temRenda ? (p.aindaEntra > 1 ? `<p class="espera">Conta com ${R(p.aindaEntra)} que ainda não entraram. Sem isso, ${p.garantido >= 0 ? `sobram ${R(p.garantido)}` : `faltam ${R(-p.garantido)}`}.</p>` : '') + contaAberta(p) : '<button class="texto" data-acao="renda">Informar renda</button>'}<button class="bt ouro" data-acao="posso">Posso comprar?</button></div>`;
      dir += `<section class="folha depois"><h2>Falta pagar este mês</h2><p class="fraca pequena">${v.length ? 'Pelos últimos 3 meses, é o que você costuma pagar e ainda não apareceu. Quando o pagamento aparecer nos gastos, some daqui.' : 'Nada pendente, pelo que o app conhece dos últimos 3 meses.'}</p>${v.length ? `<ul class="lista">${v.slice(0, 12).map(x => `<li><div class="item">${x.ref && x.k[0] !== 'p' ? `<button class="texto n" data-acao="${x.k[0] === 'c' ? 'avulsa' : 'recorrente'}" data-id="${e(x.ref.id)}" aria-label="Editar ${e(x.nome)}">${e(N.titulo(x.nome))}</button>` : `<span class="n">${e(N.titulo(x.nome))}</span>`}<span class="v">${x.ref && x.ref.media ? 'cerca de ' : ''}${R(x.valor)}</span><small>${TIPO[x.tipo]}</small>${x.ref && x.ref.auto && x.quando >= hoje ? `<small>Costuma ser dia ${+x.data.slice(8)}</small>` : prazo(x)}${x.ref ? botoesConta(x) : ''}</div></li>`).join('')}</ul>${v.length > 12 ? `<p class="pequena fraca">E mais ${v.length - 12}, em Compromissos.</p>` : ''}<p class="pequena"><b>Total: ${R(p.falta)}</b></p>` : ''}<button class="texto" data-acao="avulsa">Falta alguma? Adicionar conta</button></section>`;
    }
    if (!V.pessoa) dir += blocoReserva();
    return topo(true) + `<section class="painel"><div><h1>${comNome(frase)}</h1>${r.saiu > 0 ? `<p>O que mais pesou: ${maior[1].toLowerCase()}, com ${R(r.grupos[maior[0]])}.</p>` : ''}</div>${lado}</section><div class="duas inicio ${dir ? '' : 'uma'}"><div class="pilha">${esq}</div>${dir ? `<div class="pilha">${dir}</div>` : ''}</div>`;
  }

  function vindaVazia() {
    return `<div class="vinda"><h1>Traga seus lançamentos para descobrir por que não sobra</h1><p>O ideal são três meses de conta e de cartão. Com isso o app acha parcelas e assinaturas sozinho.</p>
      <div class="linha-bt"><button class="bt forte" data-acao="conectar">Conectar banco</button><button class="bt" data-acao="importar">Importar PDF, OFX ou CSV</button>${loja.tipo === 'exemplo' ? '' : '<button class="bt" data-acao="exemplo">Ver com dados de exemplo</button>'}</div><h2>Prefere anotar você mesmo?</h2><p>Registre os gastos e as contas a pagar. No dia de cada conta, o app pergunta se você já pagou.</p><div class="linha-bt"><button class="bt" data-acao="novo">Anotar gasto</button><button class="bt" data-acao="avulsa">Cadastrar conta a pagar</button></div></div>`;
  }

  function filtrados() {
    const ix = N.indice(V), b = N.semAcento(ui.busca).toLowerCase();
    return V.tx.filter(t => (b || N.mesDe(V, t, ix) === ui.mes) && (!ui.cat || t.categoria === ui.cat) && (!ui.conta || t.conta === ui.conta) && (!b || N.semAcento(t.desc + ' ' + (t.nome || '') + ' ' + N.categoria(S, t.categoria).nome).toLowerCase().includes(b)))
      .sort((a, c) => c.data.localeCompare(a.data) || a.id.localeCompare(c.id));
  }
  // Na lista, a inicial já diz de quem é: tira o nome da pessoa e o número da conta
  function contaCurta(c) {
    if (!c) return '';
    const nomes = S.titulares.flatMap(t => N.semAcento(t.nome).toLowerCase().split(/\s+/)).filter(x => x.length > 2);
    return c.nome.split(/\s+/).filter(p => !nomes.includes(N.semAcento(p).toLowerCase()) && !/^\d{4}$/.test(p)).join(' ').replace(/ de$/i, '') || c.nome;
  }
  function listaTx() {
    const l = filtrados(); if (!l.length) return `<p class="fraca" style="padding:1.5rem 0">Nenhum lançamento ${ui.busca || ui.cat || ui.conta ? 'com esse filtro' : 'neste mês'}.</p>`;
    const ixL = N.indice(V); let d = '', h = `<p class="pequena fraca" style="padding-top:.75rem">${l.length} lançamento${l.length > 1 ? 's' : ''}${ui.busca ? ', em todos os meses' : ''}</p><ul class="lista">`;
    for (const t of l.slice(0, ui.limite)) {
      if (t.data !== d) { d = t.data; h += `</ul><h3 class="dia-t">${d === hoje ? 'Hoje' : new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: ui.busca ? 'numeric' : undefined })}</h3><ul class="lista">`; }
      const c = contaDe(t.conta), pp = N.papel(V, t, ixL), fora = !t.ignorar && ['neutro', 'entre', 'guardado'].includes(pp.tipo);
      h += `<li><button class="item ic ${t.ignorar ? 'riscado' : fora ? 'fora' : ''}" data-acao="editar" data-id="${e(t.id)}">${chip(t)}<span class="ln"><span class="n">${e(N.titulo(N.nomeLimpo(t)))}</span><span class="v ${t.valor > 0 && !fora ? 'bom' : ''}">${fora ? '' : t.valor > 0 ? '+ ' : '− '}${R(Math.abs(t.valor))}</span></span><span class="ln"><small ${entra(t.categoria) ? `data-dica="${e(entra(t.categoria))}"` : ''} class="${t.categoria === 'outros' ? 'aviso' : ''}">${t.parcela ? `Parcela ${t.parcela.n}/${t.parcela.total}, ` : ''}${fora ? (pp.tipo === 'entre' ? (t.valor < 0 ? 'Para ' : 'De ') + e(nomeP(pp.com)) : e(N.categoria(S, t.categoria).nome)) + (t.valor < 0 ? ', não é gasto' : ', não é renda') : e(N.categoria(S, t.categoria).nome)}</small><small>${varias() && !V.pessoa ? avatar(N.donoDaConta(S, t.conta), 'mini') : ''}${e(contaCurta(c))}${t.pendente ? ', pendente' : ''}</small></span></button></li>`;
    }
    return h + '</ul>' + (l.length > ui.limite ? '<button class="bt" data-acao="mais-linhas" style="margin-top:1rem">Mostrar mais</button>' : '');
  }
  function gastos() {
    const r = N.resumo(V, ui.mes), cs = Object.entries(r.categorias).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]), mx = cs.length ? cs[0][1] : 1;
    const usadas = N.categoriasDe(S).filter(c => V.tx.some(t => t.categoria === c.id));
    return topo(true) + `<div class="titulo"><h1>${V.pessoa ? e(nomeP(V.pessoa)) + ': ' : ''}${r.saiu > 0 ? `${R(r.saiu)} de gastos em ${N.nomeMes(ui.mes).split(' ')[0]}` : `Sem gastos em ${N.nomeMes(ui.mes).split(' ')[0]}`}</h1></div>
      <div class="duas"><section class="folha"><div class="filtros"><input type="search" id="busca" placeholder="Buscar em todos os meses" aria-label="Buscar lançamentos" value="${e(ui.busca)}"><select id="f-conta" aria-label="Filtrar por conta"><option value="">Todas as contas</option>${V.contas.map(c => `<option value="${e(c.id)}" ${ui.conta === c.id ? 'selected' : ''}>${e(c.nome)}</option>`).join('')}</select></div>
      ${ui.cat ? `<div class="faixa pequena" style="margin:.5rem 0 0"><span>Mostrando: <b>${e(N.categoria(S, ui.cat).nome)}</b>${entra(ui.cat) ? `<br><small class="fraca">${e(entra(ui.cat))}</small>` : ''}</span><button class="texto" data-acao="ver-cat" data-cat="">Ver tudo</button></div>` : ''}<div id="lista">${listaTx()}</div></section>
      <section class="folha"><h2>Por categoria</h2><p class="fraca pequena so-toque">Toque em uma categoria para ver o que entra nela.</p><div class="barras">${cs.map(([c, v]) => `<button class="barra" ${dica(c)} data-acao="ver-cat" data-cat="${ui.cat === c ? '' : e(c)}" aria-pressed="${ui.cat === c}"><b>${e(N.categoria(S, c).nome)}</b><span>${R(v)}</span><span class="t"><i style="--larg:${v / mx * 100}%;--cor:${cor(N.GRUPOS[N.categoria(S, c).grupo] ? N.categoria(S, c).grupo : 'dia')}"></i></span></button>`).join('') || '<p class="fraca">Nada ainda.</p>'}</div>
      <label style="margin-top:1rem">Ver outra categoria<select id="f-cat"><option value="">Todas</option>${usadas.map(c => `<option value="${e(c.id)}" ${ui.cat === c.id ? 'selected' : ''}>${e(c.nome)}</option>`).join('')}</select></label></section></div>`;
  }

  function contasAPagar() {
    const l = N.agenda(V, hoje).filter(x => x.perguntar || x.tipo === 'avulsa'), T = { fixas: 'Conta fixa', assinaturas: 'Assinatura', parcelas: 'Parcela', avulsa: 'Só desta vez' };
    return `<section class="folha" style="margin-bottom:1.25rem"><h2>Contas a pagar</h2><p class="fraca pequena">No dia de cada uma, o app pergunta se você já pagou. Se sim, ela entra nos gastos.</p>${l.length ? `<ul class="lista">${l.map(x => `<li><div class="item">${x.tipo === 'avulsa' ? `<button class="texto n" data-acao="avulsa" data-id="${e(x.ref.id)}" aria-label="Editar ${e(x.nome)}">${e(x.nome)}</button>` : `<span class="n">${e(x.nome)}</span>`}<span class="v">${R(x.valor)}</span><small>${!V.pessoa && varias() && x.ref.titular ? avatar(x.ref.titular, 'mini') : ''}${T[x.tipo]}</small>${prazo(x)}${botoesConta(x)}</div></li>`).join('')}</ul>` : ''}<button class="bt" data-acao="avulsa">Adicionar conta a pagar</button></section>`;
  }
  function compromissos() {
    const ps = N.parcelamentos(V, hoje).filter(g => !g.encerrado), sg = N.sugerirRecorrentes(V, hoje), mes = hoje.slice(0, 7), rec = V.recorrentes;
    const pm = N.soma(N.parcelasNoMes(ps, mes), g => g.valor), rs = N.soma(rec, x => +x.valor), rest = N.soma(ps, g => g.restante);
    const linhaRec = (t) => { const l = rec.filter(r => r.tipo === t).sort((a, b) => b.valor - a.valor); return l.length ? `<ul class="lista">${l.map(r => `<li><button class="item" data-acao="recorrente" data-id="${e(r.id)}"><span class="n">${e(r.nome)}</span><span class="v">${R(r.valor)}</span><small>${r.auto && r.tipo === 'fixas' ? `Perto do dia ${+r.dia}${r.media ? ', valor médio' : ''}` : `Todo dia ${+r.dia}`}</small><small>${R(r.valor * 12)} por ano</small></button>${r.auto ? `<button class="texto pequena" data-acao="apagar-rec" data-id="${e(r.id)}" aria-label="${e(r.nome)} não se repete">${r.tipo === 'assinaturas' ? 'Não é assinatura' : 'Não se repete'}</button>` : ''}</li>`).join('')}</ul>` : '<p class="fraca">Nada cadastrado.</p>'; };
    return topo(false) + `<div class="titulo"><h1>${V.pessoa ? e(nomeP(V.pessoa)) + ': ' : ''}${R(pm + rs)} por mês já têm dono</h1><p class="fraca">${R(pm)} em parcelas e ${R(rs)} em contas e assinaturas.</p></div>
      ${sg.length ? `<section class="folha confirmar" style="margin-bottom:1.25rem"><h2>Você reconhece ${sg.length > 1 ? 'estas cobranças' : 'esta cobrança'}?</h2><p class="fraca pequena">Apareceram em mais de um mês, com valor parecido, e não são de uma empresa que o app conhece. Diga o que são.</p><ul class="lista">${sg.slice(0, 8).map(s => { const a = `data-chave="${e(s.chave)}" data-titular="${e(s.titular || '')}"`; return `<li><div class="item"><span class="n">${e(s.nome)}</span><span class="v">${R(s.valor)}</span><small>${!V.pessoa && varias() ? avatar(s.titular, 'mini') : ''}${s.vezes} meses, perto do dia ${s.dia}</small><span class="responder"><button class="texto" data-acao="sim-rec" ${a} aria-label="${e(s.nome)}: reconheço e se repete">Reconheço, se repete</button><button class="texto" data-acao="nao-rec" ${a} aria-label="${e(s.nome)}: reconheço, não se repete">Não se repete</button><button class="texto ruim" data-acao="nao-reconheco" ${a} aria-label="Não reconheço ${e(s.nome)}">Não reconheço</button></span></div></li>`; }).join('')}</ul></section>` : ''}
      ${contasAPagar()}<div class="duas iguais"><section class="folha"><h2>Parcelas</h2>${ps.length ? `<p class="fraca pequena">Faltam ${R(rest)} depois deste mês.</p><div class="barras">${ps.map(g => `<${g.auto ? 'div' : 'button'} class="barra" ${g.auto ? '' : `data-acao="parcela" data-id="${e(g.id)}"`}><b>${e(N.titulo(g.nome))}</b><span>${R(g.valor)}</span><span class="t"><i style="--larg:${g.atual / g.total * 100}%;--cor:var(--parcelas)"></i></span><small class="fraca">${g.atual ? `Parcela ${g.atual} de ${g.total}` : `${g.total} parcelas, começa em ${mesCurto(g.inicio)}`}</small><small class="fraca">Acaba em ${mesCurto(g.fim)}</small></${g.auto ? 'div' : 'button'}>`).join('')}</div>` : '<p class="fraca">Nenhuma parcela em aberto. As do cartão aparecem sozinhas quando você conecta ou importa.</p>'}<button class="texto" data-acao="parcela">Adicionar parcela</button></section>
      <div class="pilha"><section class="folha"><h2>Assinaturas</h2>${linhaRec('assinaturas')}<button class="texto" data-acao="recorrente" data-tipo="assinaturas">Adicionar assinatura</button></section><section class="folha"><h2>Contas fixas</h2>${linhaRec('fixas')}<button class="texto" data-acao="recorrente" data-tipo="fixas">Adicionar conta fixa</button></section></div></div>`;
  }

  function futuro() {
    const f = N.futuro(V, hoje, 12), mx = Math.max(1, ...f.map(x => Math.max(x.total, x.renda))), renda = f[0].renda;
    const pc = (v) => (v / mx * 100).toFixed(2) + '%', ult = f[11], ganho = N.arred(f[0].total - ult.total);
    return topo(false) + `<div class="titulo"><h1>${V.pessoa ? e(nomeP(V.pessoa)) + ': ' : ''}${f[0].total > 0 ? `${V.pessoa ? N.nomeMes(f[0].mes).split(' ')[0] : maius(N.nomeMes(f[0].mes).split(' ')[0])} já começa com ${R(f[0].total)} comprometidos` : 'Nada comprometido nos próximos meses'}</h1>${renda && f[0].total ? `<p class="fraca">É ${Math.round(f[0].total / renda * 100)}% da renda de ${R(renda)}.${ganho > 0 ? ` Sem novas parcelas, em um ano você terá ${R(ganho)} a mais por mês.` : ''}</p>` : ''}<button class="texto" data-acao="renda">${V.config.renda || (!V.pessoa && S.titulares.some(t => +t.renda > 0)) ? 'Mudar renda mensal' : 'Informar renda mensal'}</button></div>
      <section class="folha"><div class="chaves"><span style="--cor:var(--fixas)">Contas fixas</span><span style="--cor:var(--assinaturas)">Assinaturas</span><span style="--cor:var(--parcelas)">Parcelas</span>${f.some(x => x.avulsas) ? '<span style="--cor:var(--ouro)">Contas a pagar</span>' : ''}<span style="--cor:var(--trilho)">${renda ? 'Livre' : ''}</span></div>
      <div class="meses" style="margin-top:1rem">${f.map(x => `<div class="l"><b>${maius(mesCurto(x.mes))}</b><span class="tr">${['fixas', 'assinaturas', 'parcelas', 'avulsas'].map(g => x[g] > 0 ? `<i style="--larg:${pc(x[g])};--cor:${g === 'avulsas' ? 'var(--ouro)' : cor(g)}"></i>` : '').join('')}</span><span class="v">${renda ? `<span class="${x.livre < 0 ? 'ruim' : ''}">${x.livre < 0 ? 'faltam' : 'livres'} ${R(Math.abs(x.livre))}</span>` : R(x.total)}</span>${x.terminam.length ? `<span class="solta">Última parcela: ${x.terminam.map(g => `${e(N.titulo(g.nome))} (${R(g.valor)})`).join(', ')}</span>` : ''}</div>`).join('')}</div></section>`;
  }

  function ajustes() {
    const c = S.config, quando = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'nunca';
    return topo(false) + `<h1 class="titulo">Ajustes</h1><div class="ajustes">
      <section class="folha ajuste"><header><h2>Bancos conectados</h2><p class="fraca">Pelo Meu Pluggy (Open Finance). O app só lê, nunca movimenta dinheiro.</p></header><div class="corpo">
        ${S.conexoes.length ? `<ul class="lista">${S.conexoes.map(x => `<li><div class="item"><span class="n">${e(x.banco)}</span><button class="bt perigo" data-acao="desconectar" data-id="${e(x.id)}">Desconectar</button><small style="white-space:normal">${x.erro ? `<span class="ruim">${e(x.erro)}</span>` : `Dados do banco de ${quando(x.atualizadoEm)}`}. Última busca: ${quando(x.ultima)}</small></div></li>`).join('')}</ul>` : ''}
        <div class="linha-bt"><button class="bt forte" data-acao="conectar">Conectar banco</button>${S.conexoes.length ? `<button class="bt" data-acao="sincronizar" ${ui.sinc ? 'disabled' : ''}>${ui.sinc ? 'Buscando…' : 'Buscar agora'}</button>` : ''}</div></div></section>
      ${S.titulares.length ? `<section class="folha ajuste"><header><h2>Pessoas</h2><p class="fraca">De quem são os bancos. Cada pessoa usa as próprias chaves do Meu Pluggy.</p></header><div class="corpo"><ul class="lista">${S.titulares.map(t => `<li><div class="item pessoa"><span class="n">${avatar(t.id, 'mini')}${e(t.nome)}</span><span class="linha-bt"><button class="bt" data-acao="editar-pessoa" data-id="${e(t.id)}" aria-label="Editar ${e(t.nome)}">Editar</button><button class="bt" data-acao="chaves" data-id="${e(t.id)}" aria-label="Trocar chaves de ${e(t.nome)}">Trocar chaves</button><button class="bt perigo" data-acao="tirar-chaves" data-id="${e(t.id)}" aria-label="Remover ${e(t.nome)}">Remover</button></span><small>${+t.renda ? `Renda de ${R(t.renda)}` : 'Renda pela média dos últimos meses'}</small></div></li>`).join('')}</ul><div><button class="bt" data-acao="chaves">Adicionar pessoa</button></div></div></section>` : ''}
      <section class="folha ajuste"><header><h2>Importar arquivo</h2><p class="fraca">Aceita PDF, OFX e CSV, de conta ou de cartão. O arquivo é lido neste aparelho. Se o banco oferecer OFX, prefira: é o mais exato. Pode importar o mesmo arquivo de novo: nada entra repetido.</p></header><div class="corpo"><div class="linha-bt"><button class="bt" data-acao="importar">Escolher arquivo</button></div></div></section>
      <section class="folha ajuste"><header><h2>Contas e cartões</h2></header><div class="corpo">${S.contas.length ? `<ul class="lista">${S.contas.map(x => `<li><button class="item" data-acao="conta" data-id="${e(x.id)}"><span class="n">${e(x.nome)}</span><span class="v">${x.tipo === 'banco' && x.saldo != null ? R(x.saldo) : ''}</span><small>${x.tipo === 'cartao' ? (x.vence ? `Fecha dia ${x.fecha || '?'}, vence dia ${x.vence}` : 'Informe fechamento e vencimento') : 'Conta'}${S.titulares.length ? (N.donoDaConta(S, x.id) ? ', de ' + e(nomeP(N.donoDaConta(S, x.id))) : ', sem pessoa definida') : ''}</small></button></li>`).join('')}</ul>` : '<p class="fraca">Aparecem aqui quando você conecta ou importa.</p>'}</div></section>
      <section class="folha ajuste"><header><h2>Acertar as contas</h2><p class="fraca">Três informações que deixam os totais mais certos. O app funciona sem elas: ajuste se algum número parecer errado.</p></header><div class="corpo"><form class="form regras" data-form="config">
        <div><h3>Pix entre contas da casa</h3><p class="fraca">Mandar dinheiro de um banco seu para outro, ou para quem divide o Finora com você, não é gasto: o dinheiro continua na casa. Com os nomes completos, o app reconhece esses Pix e deixa fora dos gastos e das entradas.</p><label>Nome completo de cada pessoa, como aparece no Pix<input name="nome" placeholder="Ex.: Ana Souza Lima, João Lima" value="${e(c.nome)}" autocomplete="off"></label><p class="fraca pequena">Separe os nomes com vírgula. Só o primeiro nome não basta.</p></div>
        <div><h3>Quanto entra por mês</h3><p class="fraca">O app usa a renda para calcular quanto sobra. Sem ela, usa a média dos últimos 3 meses.</p>${varias() ? '<div><button type="button" class="bt" data-acao="renda">Informar a renda de cada pessoa</button></div>' : `<label>Renda mensal, já com os descontos<input name="renda" inputmode="decimal" value="${c.renda ? String(c.renda).replace('.', ',') : ''}" placeholder="Em branco, usa a média"></label>`}</div>
        <div><h3>Em que mês entra a compra do cartão</h3><p class="fraca">Exemplo: você compra em 28 de março e a fatura vence em 10 de abril. O gasto aparece em março ou em abril? Compras parceladas não mudam: cada parcela entra no mês da sua fatura.</p><label>Compras à vista no cartão entram<select name="modoCartao"><option value="compra">no mês da compra (março)</option><option value="fatura" ${c.modoCartao === 'fatura' ? 'selected' : ''}>no mês da fatura (abril)</option></select></label></div>
        <div><button class="bt forte">Salvar</button></div></form></div></section>
      <section class="folha ajuste"><header><h2>Categorias</h2><p class="fraca">Crie só se as prontas não servirem.</p></header><div class="corpo">${S.categorias.length ? `<ul class="lista">${S.categorias.map(x => `<li><div class="item"><span class="n">${e(x.nome)}</span><button class="bt perigo" data-acao="apagar-cat" data-id="${e(x.id)}">Apagar</button><small>${N.GRUPOS[x.grupo]}</small></div></li>`).join('')}</ul>` : ''}<form class="form" data-form="categoria"><div class="par"><label>Nome<input name="nome" required maxlength="40"></label><label>Entra em<select name="grupo"><option value="dia">Dia a dia</option><option value="fixas">Contas fixas</option><option value="assinaturas">Assinaturas</option></select></label></div><div><button class="bt">Criar categoria</button></div></form>
        ${S.regras.length ? `<details><summary>${S.regras.length} regra${S.regras.length > 1 ? 's' : ''} que o app aprendeu com você</summary><ul class="lista">${S.regras.map((x, i) => `<li><div class="item"><span class="n">${e(N.titulo(x.chave))}</span><button class="bt" data-acao="apagar-regra" data-i="${i}">Esquecer</button><small>${e(N.categoria(S, x.categoria).nome)}</small></div></li>`).join('')}</ul></details>` : ''}</div></section>
      ${blocoAvisos()}
      ${instalado() ? '' : '<section class="folha ajuste"><header><h2>Instalar</h2><p class="fraca">O Finora vira um ícone no celular ou no computador e abre em tela cheia.</p></header><div class="corpo"><div><button class="bt" data-acao="instalar">Instalar neste aparelho</button></div></div></section>'}
      <section class="folha ajuste"><header><h2>Seus dados</h2><p class="fraca">${loja.tipo === 'nuvem' ? `Guardados na nuvem, como ${e(usuario && usuario.email)}. Outros usuários não veem seus dados, mas quem administra este Finora tem acesso ao banco de dados.` : 'Guardados só neste navegador. Se limpar o histórico dele, perde tudo: baixe uma cópia.'}</p></header><div class="corpo"><div class="linha-bt"><button class="bt" data-acao="backup">Baixar cópia</button><button class="bt" data-acao="restaurar">Restaurar cópia</button><button class="bt" data-acao="csv">Baixar planilha CSV</button><button class="bt" data-acao="exemplo" ${loja.tipo === 'exemplo' ? 'disabled' : ''}>Ver exemplo</button><button class="bt perigo" data-acao="limpar">Apagar tudo</button>${usuario ? '<button class="bt" data-acao="sair">Sair da conta</button>' : ''}</div></div></section></div>`;
  }

  // ---------- Formulários ----------
  const opCat = (sel) => ['dia', 'fixas', 'assinaturas', 'entrada', 'neutro'].map(g => `<optgroup label="${{ ...N.GRUPOS, entrada: 'Entradas', neutro: 'Não conta como gasto' }[g]}">${N.categoriasDe(S).filter(c => c.grupo === g).map(c => `<option value="${e(c.id)}" ${c.id === sel ? 'selected' : ''}>${e(c.nome)}</option>`).join('')}</optgroup>`).join('');
  const opConta = (sel) => S.contas.map(c => `<option value="${e(c.id)}" ${c.id === sel ? 'selected' : ''}>${e(c.nome)}</option>`).join('');
  const brl = (v) => v ? String(v.toFixed(2)).replace('.', ',') : '';
  const campoV = (n, r, v, x) => `<label>${r}<input name="${n}" inputmode="decimal" placeholder="0,00" value="${brl(v)}" ${x || 'required'}></label>`;

  function formNovo() {
    abrir('Anotar', `<form class="form" data-form="novo"><div class="escolha"><label><input type="radio" name="sentido" value="-1" checked>Gasto</label><label><input type="radio" name="sentido" value="1">Entrada</label></div>
      ${campoV('valor', 'Valor', 0, 'required autofocus')}<label>No que foi<input name="desc" required maxlength="80"></label>
      <label>Categoria<select name="categoria"><option value="">Escolher pelo nome</option>${opCat('')}</select></label>
      <div class="par"><label>Conta<select name="conta">${opConta((V.pessoa && (V.contas[0] || {}).id) || '')}${(varias() ? S.titulares.map(t => ['dinheiro-' + t.id, 'Dinheiro de ' + N.primeiroNome(t)]) : [['dinheiro', 'Dinheiro']]).filter(x => !contaDe(x[0])).map(x => `<option value="${e(x[0])}">${e(x[1])}</option>`).join('')}</select></label><label>Data<input type="date" name="data" value="${hoje}" required></label></div><button class="bt forte">Salvar</button></form>`);
  }
  const ehPix = (t) => t.categoria !== 'transferencia' && (contaDe(t.conta) || {}).tipo === 'banco' && /PIX|TRANSF|\bTED\b|\bDOC\b/.test(N.semAcento(t.desc).toUpperCase());
  const nomeNoPix = (t) => N.nomeLimpo({ ...t, nome: '' }).replace(/^(pix|transfer[êe]ncia)( (para|de|enviad[oa]|recebid[oa]|pelo pix))*\s*[-:]?\s*/i, '').trim();
  function formDaCasa(t) {
    const n = nomeNoPix(t);
    abrir('Quem é?', `<p><b>${e(n || N.nomeLimpo(t))}</b></p><p class="fraca">Os Pix com este nome deixam de contar como gasto e como renda, inclusive os que já estão aqui.</p><div class="linha-bt">${S.titulares.length > 1 ? S.titulares.map(p => `<button class="bt" data-acao="da-casa-ok" data-id="${e(t.id)}" data-p="${e(p.id)}">${e(N.primeiroNome(p))}</button>`).join('') + `<button class="bt" data-acao="da-casa-ok" data-id="${e(t.id)}" data-p="">Outra pessoa da casa</button>` : `<button class="bt forte" data-acao="da-casa-ok" data-id="${e(t.id)}" data-p="">Sou eu ou alguém da casa</button>`}</div><p class="fraca pequena">Use só para quem divide as contas com você. Se os gastos dessa pessoa não entram no Finora, o dinheiro some do total.</p>`);
  }
  function formTx(t) {
    const k = N.chave(t.desc), iguais = S.tx.filter(x => x.id !== t.id && N.chave(x.desc) === k).length;
    abrir(N.titulo(N.nomeLimpo(t)), `<p><b class="${t.valor > 0 ? 'bom' : ''}">${R(Math.abs(t.valor))}</b> em ${t.data.split('-').reverse().join('/')}, ${e((contaDe(t.conta) || {}).nome)}.<br><span class="fraca pequena" style="overflow-wrap:anywhere">No extrato: ${e(t.desc)}</span></p>
      <form class="form" data-form="tx" data-id="${e(t.id)}"><label>Categoria<select name="categoria">${opCat(t.categoria)}</select></label><p class="fraca pequena entra">${e(entra(t.categoria))}</p>
      ${k.length >= 3 ? `<label class="marca-ok"><input type="checkbox" name="todos" checked><span>Usar sempre para “${e(N.titulo(k))}”${iguais ? `, incluindo ${iguais} que já ${iguais > 1 ? 'estão' : 'está'} aqui` : ''}</span></label>` : ''}
      <label>Nome que você prefere ver<input name="nome" value="${e(t.nome || '')}" placeholder="${e(N.nomeLimpo(t))}" maxlength="80"></label>
      <label class="marca-ok"><input type="checkbox" name="ignorar" ${t.ignorar ? 'checked' : ''}><span>Não contar este lançamento</span></label>
      <div class="linha-bt"><button class="bt forte">Salvar</button>${ehPix(t) ? `<button type="button" class="bt" data-acao="da-casa" data-id="${e(t.id)}">É alguém da casa</button>` : ''}${t.origem === 'manual' ? `<button type="button" class="bt perigo" data-acao="apagar-tx" data-id="${e(t.id)}">Apagar</button>` : ''}</div></form>`);
  }
  const campoPerguntar = (liga) => `<label class="marca-ok"><input type="checkbox" name="perguntar" ${liga ? 'checked' : ''}><span>Perguntar no dia se já paguei${N.soManual(S) ? '' : '<br><small class="fraca">Se o banco desta conta está conectado, deixe desmarcado: o pagamento já aparece sozinho.</small>'}</span></label>`;
  function formAvulsa(c) {
    abrir(c ? c.nome : 'Conta a pagar', `<form class="form" data-form="avulsa" data-id="${c ? e(c.id) : ''}"><label>O que você vai pagar<input name="nome" required maxlength="60" value="${c ? e(c.nome) : ''}" placeholder="Ex.: conta de luz"></label><div class="par">${campoV('valor', 'Valor', c ? +c.valor : 0)}<label>Dia do pagamento<input type="date" name="data" required value="${c ? e(c.data) : ''}"></label></div>
      ${c ? '' : '<label>Repete?<select name="repete"><option value="">Só desta vez</option><option value="mes">Todo mês, nesse dia</option></select></label>'}<label>Categoria<select name="categoria"><option value="">Escolher pelo nome</option>${opCat(c ? c.categoria : '')}</select></label>${campoPessoa(c ? c.titular : V.pessoa)}${campoPerguntar(c ? c.perguntar !== false : true)}<div class="linha-bt"><button class="bt forte">Salvar</button>${c ? `<button type="button" class="bt perigo" data-acao="apagar-avulsa" data-id="${e(c.id)}">Remover</button>` : ''}</div></form>`);
  }
  function formRec(r, tipo) {
    abrir(r ? r.nome : tipo === 'fixas' ? 'Nova conta fixa' : 'Nova assinatura', `<form class="form" data-form="rec" data-id="${r ? e(r.id) : ''}"><label>Nome${r ? '' : ', como aparece no extrato'}<input name="nome" required maxlength="60" value="${r ? e(r.nome) : ''}"></label><div class="par">${campoV('valor', 'Valor por mês', r ? +r.valor : 0)}<label>Dia do mês<input type="number" name="dia" min="1" max="31" required value="${r ? +r.dia : ''}"></label></div>
      <label>Tipo<select name="tipo"><option value="assinaturas">Assinatura</option><option value="fixas" ${(r ? r.tipo : tipo) === 'fixas' ? 'selected' : ''}>Conta fixa</option></select></label>${campoPessoa(r ? r.titular : V.pessoa)}${campoPerguntar(r && r.perguntar != null ? r.perguntar : N.soManual(S))}<div class="linha-bt"><button class="bt forte">Salvar</button>${r ? `<button type="button" class="bt perigo" data-acao="apagar-rec" data-id="${e(r.id)}">Remover</button>` : ''}</div></form>`);
  }
  function formParc(p) {
    const at = p ? Math.max(1, N.difMes(p.inicio, hoje.slice(0, 7)) + 1) : 1;
    abrir(p ? p.nome : 'Nova parcela', `<form class="form" data-form="parc" data-id="${p ? e(p.id) : ''}"><label>O que você comprou<input name="nome" required maxlength="60" value="${p ? e(p.nome) : ''}"></label>${campoV('valor', 'Valor de cada parcela', p ? p.valor : 0)}<div class="par"><label>Parcela deste mês<input type="number" name="n" min="1" max="420" required value="${at}"></label><label>Total de parcelas<input type="number" name="total" min="2" max="420" required value="${p ? p.total : ''}"></label></div>
      <label>Cartão ou conta<select name="conta">${opConta(p && p.conta)}<option value="">Outro</option></select></label><label>Vence todo dia<input type="number" name="dia" min="1" max="31" value="${p && p.dia ? +p.dia : ''}" placeholder="Em branco, usa o vencimento do cartão"></label>${campoPessoa(p ? p.titular || N.donoDaConta(S, p.conta) : V.pessoa)}${campoPerguntar(p && p.perguntar != null ? p.perguntar : N.soManual(S))}<p class="fraca pequena">Se esta compra aparecer depois no extrato do cartão, o app usa a do extrato e não conta duas vezes.</p><div class="linha-bt"><button class="bt forte">Salvar</button>${p ? `<button type="button" class="bt perigo" data-acao="apagar-parc" data-id="${e(p.id)}">Remover</button>` : ''}</div></form>`);
  }
  function formConta(c) {
    abrir(c.nome, `<form class="form" data-form="conta" data-id="${e(c.id)}"><label>Nome<input name="nome" required maxlength="40" value="${e(c.nome)}"></label>${campoPessoa(N.donoDaConta(S, c.id))}${c.tipo === 'cartao' ? `<div class="par"><label>Dia em que fecha<input type="number" name="fecha" min="1" max="31" value="${c.fecha || ''}"></label><label>Dia em que vence<input type="number" name="vence" min="1" max="31" value="${c.vence || ''}"></label></div>` : ''}<div class="linha-bt"><button class="bt forte">Salvar</button><button type="button" class="bt perigo" data-acao="apagar-conta" data-id="${e(c.id)}">Apagar conta e lançamentos</button></div></form>`);
  }
  function linhaLimite(c, v) {
    const op = ['dia', 'fixas', 'assinaturas'].map(g => `<optgroup label="${N.GRUPOS[g]}">${N.categoriasDe(S).filter(x => x.grupo === g && x.id !== 'estorno').map(x => `<option value="${e(x.id)}" ${x.id === c ? 'selected' : ''}>${e(x.nome)}</option>`).join('')}</optgroup>`).join('');
    return `<div class="lim"><label><span class="so-leitor">Categoria</span><select name="c"><option value="">Escolha a categoria</option>${op}</select></label><label><span class="so-leitor">Limite por mês</span><input name="v" inputmode="decimal" placeholder="Limite" value="${brl(+v || 0)}"></label><button type="button" class="icone" data-acao="tirar-limite" aria-label="Tirar este limite">${ic('x')}</button></div>`;
  }
  function formLimites() {
    const mes = hoje.slice(0, 7), ant = [1, 2, 3].map(i => N.resumo(S, N.somaMes(mes, -i))).filter(x => x.saiu > 0), med = {}, n = ant.length || 1;
    ant.forEach(x => Object.keys(x.categorias).forEach(c => { med[c] = (med[c] || 0) + x.categorias[c] / n; }));
    const top = Object.entries(med).filter(x => N.categoria(S, x[0]).grupo === 'dia' && x[0] !== 'outros').sort((a, b) => b[1] - a[1]).slice(0, 4), l = Object.entries(S.limites);
    abrir('Teto e limites', `<form class="form" data-form="limites">${campoV('teto', 'Teto geral do mês', +S.config.teto || 0, ' ')}<p class="fraca pequena" style="margin-top:-.6rem">Soma todos os gastos: contas fixas, parcelas, assinaturas e dia a dia.${ant.length ? ` Sua média é ${R(N.soma(ant, x => x.saiu) / n)}.` : ''}</p>
      <div><h3>Limites por categoria</h3>${top.length ? `<p class="fraca pequena">Sua média: ${top.map(([c, v]) => `${e(N.categoria(S, c).nome)} ${R(v)}`).join(', ')}.</p>` : ''}</div>
      <div id="limites" class="form">${(l.length ? l : [['', 0]]).map(([c, v]) => linhaLimite(c, v)).join('')}</div><div><button type="button" class="bt" data-acao="mais-limite">Adicionar categoria</button></div><p class="fraca pequena">O app avisa em 80% e quando o limite é atingido.</p><button class="bt forte">Salvar</button></form>`);
  }
  function formPosso() {
    const cs = V.contas.filter(c => c.tipo === 'cartao');
    abrir('Posso comprar?', `<form class="form" id="posso" data-form="posso"><label>Quanto custa no total<input name="valor" inputmode="decimal" placeholder="0,00" autocomplete="off"></label><div class="par"><label>Em quantas vezes<select name="vezes">${Array.from({ length: 24 }, (_, i) => `<option value="${i + 1}">${i ? i + 1 + ' vezes' : 'À vista'}</option>`).join('')}</select></label><label>Como vai pagar<select name="conta">${cs.map(c => `<option value="${e(c.id)}">${e(c.nome)}</option>`).join('')}<option value="">Pix, débito ou dinheiro</option></select></label></div></form><div id="posso-res" aria-live="polite"><p class="fraca">Digite o valor para ver como ficam os próximos meses. Se a loja cobra juros, some ao total.</p></div>`);
    $('#posso [name=valor]').focus();
  }
  const mesLongo = (m) => N.nomeMes(m);
  function respostaPosso() {
    const f = new FormData($('#posso')), valor = valorDe(f, 'valor'), alvo = $('#posso-res'); if (!valor) { alvo.innerHTML = '<p class="fraca">Digite o valor para ver como ficam os próximos meses. Se a loja cobra juros, some ao total.</p>'; return; }
    const s = N.simularCompra(V, hoje, { valor, vezes: f.get('vezes'), conta: f.get('conta') });
    if (s.semRenda) { alvo.innerHTML = '<p><b>Falta a sua renda.</b> Sem ela não dá para saber o que sobra.</p><button class="bt" data-acao="renda">Informar renda</button>'; return; }
    const a = s.agora, neg = a.meses.filter(x => x.com < 0), T = { cabe: ['bom', 'Pode. Cabe no seu mês'], aperta: ['aviso', 'Cabe, mas fica apertado'], nao: ['ruim', s.jaNegativo ? 'Melhor não. Já falta dinheiro sem essa compra' : 'Não cabe agora'] }[a.nivel], i = (v) => R(Math.round(v)).replace(/,00$/, '');
    const pq = a.nivel === 'nao' ? `${neg.length > 1 ? `Faltaria dinheiro em ${neg.length} meses. O pior é ${mesLongo(a.pior.mes)}` : `Faltaria dinheiro em ${mesLongo(a.pior.mes)}`}: ${i(-a.pior.com)}.` : `No mês mais apertado, ${mesLongo(a.pior.mes)}, ainda sobrariam ${i(a.pior.com)}.`;
    const m = s.melhor, agoraMelhor = m.compra === a.compra, cab = s.cabe && s.cabe.compra !== a.compra && s.cabe.compra !== m.compra ? s.cabe : null;
    const ac = s.acabam.slice(0, 3).map(g => `${e(N.titulo(g.nome))} (${R(g.valor)})`).join(', ');
    const mx = Math.max(1, ...a.meses.map(x => Math.abs(x.sobra)), ...a.meses.map(x => Math.abs(x.com)));
    alvo.innerHTML = `<div class="veredito ${T[0]}"><b>${T[1]}</b><p>${s.vezes > 1 ? `São ${s.vezes} parcelas de ${R(s.parcela)}. ` : ''}${pq}</p></div>
      <h3>Melhor mês para comprar</h3><p>${agoraMelhor ? (a.nivel === 'nao' ? 'Esperar não melhora muito nos próximos 12 meses. O que muda a conta é gastar menos ou terminar outras dívidas.' : 'Agora. Esperar não muda quase nada.') : `${a.nivel === 'cabe' ? 'Dá para comprar já. Se puder esperar, o mês com mais folga é' : 'O mês com mais folga é'} <b>${mesLongo(m.compra)}</b>. ${m.pior.com >= 0 ? `No mês mais apertado sobrariam ${i(m.pior.com)}` : `Ainda faltariam ${i(-m.pior.com)} no pior mês`}${a.pior.com !== m.pior.com ? `, contra ${a.pior.com < 0 ? `falta de ${i(-a.pior.com)}` : i(a.pior.com)} comprando agora` : ''}.${ac ? ` Até lá termina${s.acabam.length > 1 ? 'm' : ''}: ${ac}${s.acabam.length > 3 ? ` e mais ${s.acabam.length - 3}` : ''}.` : ''}`}</p>${cab ? `<p>Se não quiser esperar tanto, a partir de <b>${mesLongo(cab.compra)}</b> já cabe com folga.</p>` : ''}
      ${s.aVista && s.vezes > 1 ? `<p>Sem parcelar: guardando tudo o que sobra, dá para pagar à vista em <b>${mesLongo(s.aVista)}</b>.</p>` : ''}${s.passaTeto.length ? `<p class="aviso">Passa do seu teto de ${R(s.teto)} em ${mesLongo(s.passaTeto[0])}${s.passaTeto.length > 1 ? ` e em mais ${s.passaTeto.length - 1}` : ''}.</p>` : ''}
      <h3>Comprando agora</h3><ul class="sobras">${a.meses.slice(0, 12).map(x => `<li><span>${maius(mesCurto(x.mes))}</span><span class="t"><i class="${x.com < 0 ? 'neg' : ''}" style="--larg:${(Math.abs(x.com) / mx * 100).toFixed(1)}%"></i></span><b class="${x.com < 0 ? 'ruim' : ''}">${x.com < 0 ? 'faltam' : 'sobram'} ${i(Math.abs(x.com))}</b></li>`).join('')}</ul>${a.meses.length > 12 ? `<p class="fraca pequena">E mais ${a.meses.length - 12} meses.</p>` : ''}
      <p class="fraca pequena">É uma estimativa: renda de ${R(s.renda)}, menos contas, parcelas, assinaturas e ${i(s.dia.valor)} por mês de gastos do dia a dia${s.dia.meses ? ` (média de ${s.dia.meses > 1 ? s.dia.meses + ' meses' : 'um mês'})` : ', pelo ritmo deste mês'}. Presentes, viagens, 13º e imprevistos ficam de fora.</p>`;
  }
  function verSemana() {
    const s = N.resumoSemana(S, hoje), i = (v) => R(Math.round(v)).replace(/,00$/, ''), d = s.gasto - s.anterior, uso = Math.round(s.usoTeto * 100), acima = s.usoTeto > s.parteMes + 0.05;
    abrir('Sua semana', `<p class="fraca pequena">Gastos do dia a dia de ${diaCurto(s.ini)} a ${diaCurto(s.fim)}</p><p class="valor-conta"><b>${R(s.gasto)}</b>${s.anterior ? ` <span class="fraca">${Math.abs(d) < 10 ? 'quase igual à semana anterior' : `${i(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} que na semana anterior`}</span>` : ''}</p>
      ${s.top ? `<p>O que mais pesou: <b>${e(s.top.nome)}</b>, com ${R(s.top.valor)}.</p>` : ''}${s.teto ? `<p class="${s.usoTeto >= 1 ? 'ruim' : acima ? 'aviso' : ''}">${s.usoTeto >= 1 ? `Você já passou do teto do mês: ${uso}%.` : `Você usou ${uso}% do teto, e o mês está em ${Math.round(s.parteMes * 100)}%. ${acima ? 'Está gastando mais rápido que o mês.' : 'Está no ritmo.'}`}</p>` : ''}
      ${s.semana == null ? '<p>Informe a renda ou um teto para saber quanto dá para gastar.</p>' : `<div class="economia"><b>${s.semana > 0 ? `${i(s.semana)} até ${diaCurto(s.ate)}` : 'Nada livre até o fim do mês'}</b></div><p class="fraca pequena">É a parte desta semana no que ainda dá para gastar no mês, já separando as contas.${s.aindaEntra > 1 && s.semana > 0 ? ` Conta com ${R(s.aindaEntra)} que ainda não entraram.` : ''}</p>`}<div class="linha-bt"><button class="bt forte" data-acao="alerta-gastos">Ver gastos</button><button class="bt" data-acao="fechar">Fechar</button></div>`);
  }
  function verAnalise() {
    const a = N.analise(V, hoje, R), nm = (m) => new Date(m + '-15T12:00').toLocaleDateString('pt-BR', { month: 'long' }), i = (v) => R(Math.round(v)).replace(/,00$/, ''), d = a.saiu - a.saiuAnt;
    if (a.vazio) return abrir('Onde dá para economizar', '<p>Ainda não há lançamentos neste mês para analisar.</p>');
    abrir('Onde dá para economizar', `<p class="fraca pequena">De 1º de ${nm(a.mes)} até hoje${a.ant ? `, comparado com ${nm(a.ant)}` : '. Não há um mês anterior completo para comparar'}${V.pessoa ? ', só de ' + e(nomeP(V.pessoa)) : ''}.</p>
      ${a.total ? `<div class="economia"><b>Até ${i(a.total)} neste mês</b></div>` : ''}<p>Até hoje entraram ${i(a.entrou)} e saíram ${i(a.saiu)}.${a.ant ? (Math.abs(d) < 10 ? ` Quase o mesmo que em ${nm(a.ant)} até o dia ${a.dia}.` : ` São ${i(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'} de gastos que em ${nm(a.ant)} até o dia ${a.dia}.`) : ''}</p>
      ${a.semCategoria > 0.15 ? `<p class="aviso"><b>${Math.round(a.semCategoria * 100)}% dos gastos estão sem categoria.</b> Classifique para a análise ficar mais certa.</p>` : ''}
      ${a.dicas.length ? `<div class="dicas">${a.dicas.map((d, k) => { const lim = +S.limites[d.id] || 0; return `<details ${k ? '' : 'open'}><summary><b>${e(d.nome)}</b>${d.economia ? `<span class="bom">− ${i(d.economia)}</span>` : ''}</summary><p>${e(d.txt)}</p><ul>${d.como.map(c => `<li>${e(c)}</li>`).join('')}</ul><div class="linha-bt">${d.limite && !V.pessoa ? (lim && lim <= d.limite ? `<span class="fraca pequena">Você já tem limite de ${i(lim)}.</span>` : `<button class="bt" data-acao="limitar" data-cat="${e(d.id)}" data-valor="${d.limite}">${lim ? 'Baixar o limite para' : 'Criar limite de'} ${i(d.limite)}</button>`) : ''}${d.cat ? `<button class="texto" data-acao="ver-cat-analise" data-cat="${e(d.cat)}">Ver lançamentos</button>` : ''}</div></details>`; }).join('')}</div>` : '<p>Nenhum gasto se destaca como fácil de cortar neste mês.</p>'}
      <p class="fraca pequena">O resto do mês é uma estimativa${a.ant ? ' pelo fim do mês passado' : ''}. Saúde, educação e doações ficam fora das sugestões. O cálculo é feito neste aparelho.</p>`);
  }
  function formReserva() {
    const v = N.reserva(S, hoje.slice(0, 7));
    abrir('Reserva', `<form class="form" data-form="reserva">${v.itens.length ? `<div><h3>Veio do banco</h3><p class="fraca pequena">Marque o que faz parte da reserva. O saldo se atualiza sozinho.</p><ul class="lista">${v.itens.map(i => `<li style="padding:.6rem 0"><label class="marca-ok"><input type="checkbox" name="inv" value="${e(i.id)}" ${i.conta ? 'checked' : ''}><span>${e(i.nome)}<br><small class="fraca">${e(i.banco)}, ${R(i.saldo)}</small></span></label></li>`).join('')}</ul></div>${campoV('outro', 'Guardado em outro lugar', v.outro, ' ')}` : `${campoV('total', 'Quanto você tem guardado hoje', v.total, ' ')}<p class="fraca pequena" style="margin-top:-.6rem">Seu banco não informou o saldo guardado. Informe uma vez: depois, o app soma o que você guardar e desconta o que retirar, pelos lançamentos em “Dinheiro guardado”.</p>`}${campoV('meta', 'Meta da reserva', v.meta, ' ')}<button class="bt forte">Salvar</button></form>`);
  }
  function formGuardar() {
    const doBanco = N.reserva(S, hoje.slice(0, 7)).doBanco;
    abrir('Guardar ou retirar', `<form class="form" data-form="guardar"><div class="escolha"><label><input type="radio" name="sentido" value="-1" checked>Guardei</label><label><input type="radio" name="sentido" value="1">Retirei</label></div>${campoV('valor', 'Valor', 0)}<div class="par"><label>Conta<select name="conta">${S.contas.filter(c => c.tipo === 'banco').map(c => `<option value="${e(c.id)}">${e(c.nome)}</option>`).join('')}</select></label><label>Data<input type="date" name="data" value="${hoje}" required></label></div><p class="fraca pequena">Isto só anota, não movimenta dinheiro. Se você guardou pelo banco, não precisa anotar: o lançamento chega sozinho em até um dia.${doBanco ? ' O total da reserva muda quando o banco atualizar o saldo.' : ''}</p><button class="bt forte">Salvar</button></form>`);
  }
  function formPessoa(t) { abrir('Editar pessoa', `<form class="form" data-form="pessoa" data-id="${e(t.id)}"><label>Nome completo, como aparece no extrato<input name="nome" required maxlength="80" value="${e(t.nome)}"></label>${campoV('renda', 'Renda mensal, já com descontos', +t.renda || 0, ' ')}<p class="fraca pequena">Com a renda em branco, o app usa a média dos últimos 3 meses.</p><button class="bt forte">Salvar</button></form>`); }
  function formRenda() {
    const quem = V.pessoa ? S.titulares.filter(t => t.id === V.pessoa) : varias() ? S.titulares : [];
    abrir('Renda mensal', `<form class="form" data-form="renda">${quem.length ? `<p class="fraca">Quanto cai na conta por mês, já com descontos.</p>` + quem.map(t => campoV('r-' + e(t.id), e(N.primeiroNome(t)), +t.renda || 0, ' ')).join('') : campoV('renda', 'Quanto cai na conta por mês, já com descontos', S.config.renda, ' ')}<p class="fraca pequena">Em branco, o app usa a média dos últimos 3 meses.</p><button class="bt forte">Salvar</button></form>`);
  }

  function garantirConta(id) { // "dinheiro" só vira conta quando é usado
    let c = contaDe(id); if (c) return c;
    const dono = S.titulares.find(t => id === 'dinheiro-' + t.id); c = { id: dono ? 'dinheiro-' + dono.id : 'dinheiro', nome: dono ? 'Dinheiro de ' + N.primeiroNome(dono) : 'Dinheiro', tipo: 'banco', ...(dono ? { titular: dono.id } : {}) };
    if (contaDe(c.id)) return contaDe(c.id);
    S.contas.push(c); salvarGeral(); return c;
  }
  const opContaDinheiro = (sel) => opConta(sel) + (varias() ? S.titulares.map(t => ['dinheiro-' + t.id, 'Dinheiro de ' + N.primeiroNome(t)]) : [['dinheiro', 'Dinheiro']]).filter(x => !contaDe(x[0])).map(x => `<option value="${e(x[0])}" ${x[0] === sel ? 'selected' : ''}>${e(x[1])}</option>`).join('');
  const valorDe = (f, n) => { const v = Math.abs(N.numero(f.get(n))); return isFinite(v) ? N.arred(v) : 0; };
  const ENVIOS = {
    novo(f) {
      const v = valorDe(f, 'valor'); if (!v) return 'Digite um valor maior que zero.';
      if (!N.ehData(f.get('data'))) return 'Escolha uma data válida.';
      const c = garantirConta(f.get('conta'));
      const t = { id: N.novoId(), conta: c.id, data: f.get('data'), desc: f.get('desc').trim(), valor: v * +f.get('sentido'), origem: 'manual' };
      if (c.tipo === 'cartao') t.mesFatura = N.mesDaFatura(t.data, c);
      t.categoria = f.get('categoria') || N.classificar(S, t, c); if (f.get('categoria')) t.catManual = true;
      S.tx.push(t); salvarTx([t]); recado('Salvo em ' + N.categoria(S, t.categoria).nome + '.');
    },
    tx(f, id) {
      const t = S.tx.find(x => x.id === id), cat = f.get('categoria'), mudou = [t]; if (!t) return;
      const trocou = cat !== t.categoria; t.categoria = cat; if (trocou) t.catManual = true;
      const n = f.get('nome').trim(); if (n) t.nome = n; else delete t.nome;
      if (f.get('ignorar')) t.ignorar = true; else delete t.ignorar;
      if (trocou && f.get('todos')) {
        const k = N.chave(t.desc); S.regras = S.regras.filter(r => r.chave !== k).concat({ chave: k, categoria: cat });
        S.tx.forEach(x => { if (x !== t && !x.catManual && N.chave(x.desc) === k && (x.valor > 0) === (t.valor > 0)) { x.categoria = cat; mudou.push(x); } });
        salvarGeral();
      }
      salvarTx(mudou); recado(mudou.length > 1 ? `${mudou.length} lançamentos atualizados.` : 'Lançamento atualizado.');
    },
    rec(f, id) {
      const v = valorDe(f, 'valor'); if (!v) return 'Digite um valor maior que zero.';
      const r = S.recorrentes.find(x => x.id === id), d = { nome: f.get('nome').trim(), valor: v, dia: +f.get('dia'), tipo: f.get('tipo'), perguntar: f.has('perguntar'), ...(f.has('titular') ? { titular: f.get('titular') || null } : {}) };
      if (r) { if (d.perguntar && !r.perguntar) r.criado = hoje; Object.assign(r, d); delete r.auto; delete r.ult; delete r.media; } else S.recorrentes.push({ id: N.novoId(), chave: N.chave(d.nome), criado: hoje, ...d });
      salvarGeral(); recado('Salvo.');
    },
    avulsa(f, id) {
      const v = valorDe(f, 'valor'), data = f.get('data'), nome = f.get('nome').trim(); if (!v) return 'Digite um valor maior que zero.'; if (!N.ehData(data)) return 'Escolha uma data válida.';
      const dono = f.has('titular') ? { titular: f.get('titular') || null } : {}, cat = f.get('categoria') || undefined, perguntar = f.has('perguntar'), c = S.compromissos.find(x => x.id === id);
      if (c) { if (c.data !== data) delete S.baixas['c:' + c.id]; Object.assign(c, { nome, valor: v, data, categoria: cat, perguntar, ...dono }); }
      else if (f.get('repete') === 'mes') S.recorrentes.push({ id: N.novoId(), chave: N.chave(nome), nome, valor: v, dia: +data.slice(8), tipo: cat && N.categoria(S, cat).grupo === 'assinaturas' ? 'assinaturas' : 'fixas', categoria: cat, perguntar, desde: data.slice(0, 7), criado: data < hoje ? data : hoje, ...dono });
      else S.compromissos.push({ id: N.novoId(), nome, valor: v, data, categoria: cat, perguntar, ...dono });
      salvarGeral(); recado(perguntar && data > hoje ? `Salvo. Em ${diaCurto(data)} eu pergunto se você já pagou.` : 'Salvo.');
    },
    pagar(f, k) {
      const x = contaK(k), v = valorDe(f, 'valor'); if (!x) return 'Esta conta já foi respondida.'; if (!v) return 'Digite um valor maior que zero.'; if (!N.ehData(f.get('data'))) return 'Escolha uma data válida.';
      pagou(x, { data: f.get('data'), valor: v, conta: f.get('conta') }); return false;
    },
    adiar(f, k) { const d = f.get('data'); if (!N.ehData(d) || d <= hoje) return 'Escolha um dia depois de hoje.'; adiarPara(k, d); return false; },
    parc(f, id) {
      const v = valorDe(f, 'valor'), n = +f.get('n'), total = +f.get('total'); if (!v) return 'Digite um valor maior que zero.';
      if (n > total) return 'A parcela deste mês não pode passar do total.';
      const d = { nome: f.get('nome').trim(), valor: v, total, inicio: N.somaMes(hoje.slice(0, 7), 1 - n), conta: f.get('conta'), dia: +f.get('dia') || null, perguntar: f.has('perguntar'), ...(f.has('titular') ? { titular: f.get('titular') || null } : {}) }, p = S.parcelamentos.find(x => x.id === id);
      if (p) { if (d.perguntar && !p.perguntar) p.criado = hoje; Object.assign(p, d); } else S.parcelamentos.push({ id: N.novoId(), criado: hoje, ...d });
      salvarGeral(); recado('Parcela salva.');
    },
    conta(f, id) {
      const c = contaDe(id); c.nome = f.get('nome').trim(); if (f.has('titular')) c.titular = f.get('titular') || null;
      if (c.tipo === 'cartao') {
        c.fecha = +f.get('fecha') || null; c.vence = +f.get('vence') || null;
        const m = S.tx.filter(t => t.conta === id && t.origem === 'manual'); m.forEach(t => { t.mesFatura = N.mesDaFatura(t.data, c); }); salvarTx(m);
      }
      salvarGeral(); recado('Conta salva.');
    },
    config(f) {
      S.config.nome = f.get('nome').trim(); if (f.has('renda')) S.config.renda = valorDe(f, 'renda'); S.config.modoCartao = f.get('modoCartao');
      const m = reclassificar(); salvarTx(m); salvarGeral(); recado('Ajustes salvos.');
    },
    pessoa(f, id) { const t = S.titulares.find(x => x.id === id); t.nome = f.get('nome').trim().replace(/[,;]/g, ' '); t.renda = valorDe(f, 'renda'); salvarTx(reclassificar()); salvarGeral(); recado('Pessoa salva.'); },
    renda(f) { if (f.has('renda')) S.config.renda = valorDe(f, 'renda'); else { S.titulares.forEach(t => { if (f.has('r-' + t.id)) t.renda = valorDe(f, 'r-' + t.id); }); S.config.renda = 0; } salvarGeral(); recado('Renda salva.'); },
    categoria(f) { S.categorias.push({ id: 'u' + N.novoId(), nome: f.get('nome').trim(), grupo: f.get('grupo') }); salvarGeral(); recado('Categoria criada.'); },
    limites(f) {
      const cs = f.getAll('c'), vs = f.getAll('v'), l = {};
      for (let i = 0; i < cs.length; i++) {
        const v = Math.abs(N.numero(vs[i])) || 0; if (!cs[i] && !v) continue;
        if (!cs[i]) return 'Escolha a categoria de cada limite ou tire a linha.';
        if (!v) return `Digite o limite de ${N.categoria(S, cs[i]).nome}.`;
        if (l[cs[i]]) return `${N.categoria(S, cs[i]).nome} aparece duas vezes.`;
        l[cs[i]] = N.arred(v);
      }
      S.limites = l; S.config.teto = valorDe(f, 'teto'); salvarGeral(); recado('Teto e limites salvos.');
    },
    reserva(f) {
      S.reserva = { ...S.reserva, meta: valorDe(f, 'meta') };
      if (f.has('total')) N.informarReserva(S, valorDe(f, 'total'), hoje);
      else { const sim = f.getAll('inv'); S.reserva.fora = N.reserva(S, hoje.slice(0, 7)).itens.map(i => i.id).filter(id => !sim.includes(id)); S.reserva.outro = valorDe(f, 'outro'); }
      salvarGeral(); recado('Reserva salva.');
    },
    guardar(f) {
      const v = valorDe(f, 'valor'), s = +f.get('sentido'); if (!v) return 'Digite um valor maior que zero.';
      if (!contaDe(f.get('conta'))) return 'Escolha a conta.'; if (!N.ehData(f.get('data'))) return 'Escolha uma data válida.';
      const t = { id: N.novoId(), conta: f.get('conta'), data: f.get('data'), desc: s < 0 ? 'Guardado na reserva' : 'Retirado da reserva', valor: v * s, origem: 'manual', categoria: 'guardado', catManual: true };
      S.tx.push(t); salvarTx([t]); recado(s < 0 ? 'Anotado na reserva.' : 'Retirada anotada.');
    },
    conectar: enviarConexao, chaves: enviarChaves, vincular: enviarVinculo, senhapdf: enviarSenhaPDF, importar: confirmarImportacao, mapa: aplicarMapa
  };
  function reclassificar() { // só mexe no que você não escolheu à mão
    const m = S.tx.filter(t => { if (t.catManual) return false; const c = N.classificar(S, t, contaDe(t.conta)); if (c === t.categoria || (t.categoria === 'transferencia' && ['pessoas', 'entradas'].includes(c))) return false; t.categoria = c; return true; });
    const l = [...new Set(m.concat(N.marcarTransferencias(S)))]; N.acharContas(S, hoje); return l;
  }

  // ---------- Importar arquivo ----------
  const NOVAS = [['Nubank conta', 'banco'], ['Nubank cartão', 'cartao'], ['Santander conta', 'banco'], ['Santander cartão', 'cartao'], ['Caixa conta', 'banco'], ['Outra conta', 'banco'], ['Outro cartão', 'cartao']];
  function escolherArquivo(aceita, fn) { const i = document.createElement('input'); i.type = 'file'; i.accept = aceita; i.onchange = () => i.files[0] && fn(i.files[0]); i.click(); }
  async function lerArquivo(arq) {
    if (arq.size > 8e6) return recado('Arquivo muito grande para um extrato. O limite é 8 MB.');
    if (/\.xlsx?$/i.test(arq.name)) return abrir('Este formato não serve', '<p>O arquivo é uma planilha do Excel. No site ou app do banco, exporte em PDF, OFX ou CSV.</p>');
    const bytes = new Uint8Array(await arq.arrayBuffer());
    if (N.textoDe(bytes.slice(0, 1024)).includes('%PDF-')) return lerPDF(arq.name, bytes);
    const txt = N.textoDe(bytes);
    const r = /<OFX>|<STMTTRN>/i.test(txt) ? N.lerOFX(txt) : N.lerCSV(txt);
    pendenteImp = { nome: arq.name, txt, ...r };
    if (r.precisaMapa) return formMapa();
    if (!r.lancamentos.length) return abrir('Nenhum lançamento encontrado', '<p>O arquivo foi lido, mas não tem lançamentos com data e valor. Confira se o período escolhido no banco não está vazio.</p>');
    formImportar();
  }
  let retratoPDF = '', pdfEspera = null; // PDF com senha: fica só na memória, até a pessoa digitar
  async function lerPDF(nome, bytes, senha) {
    const mostra = (...a) => { abrir(...a); return false; }; // false: não fecha a janela que acabou de abrir
    let pags; if (!senha) recado('Lendo o PDF…');
    try { pags = await LeitorPDF.abrir(bytes, senha); }
    catch (x) {
      if (x.senha === 'errada') return 'Senha incorreta. Veja no aviso ou e-mail do banco qual é a senha do PDF.';
      if (x.senha) { pdfEspera = { nome, bytes }; abrir('PDF com senha', `<p>O banco protegeu este arquivo. Costuma ser o CPF ou os primeiros números dele, sem pontos.</p><form class="form" data-form="senhapdf" autocomplete="off"><label>Senha do PDF<input type="password" name="senha" required autocomplete="off"></label><p class="fraca pequena">É a senha do arquivo, não a da sua conta no banco. Ela é usada só neste aparelho e não fica guardada.</p><button class="bt forte">Abrir</button></form>`); return false; }
      console.error(x); return mostra('Não consegui abrir este PDF', '<p>O arquivo pode estar danificado, ou a internet caiu na primeira leitura. Tente de novo ou exporte em OFX ou CSV.</p>');
    }
    pdfEspera = null; const r = LeitorPDF.interpretar(pags, hoje);
    if (r.semTexto) return mostra('Este PDF é uma imagem', '<p>Ele foi escaneado ou é uma foto, então não há texto para ler. Baixe o PDF original no app ou site do banco, ou exporte em OFX ou CSV.</p>');
    pendenteImp = { nome, ...r }; retratoPDF = LeitorPDF.retrato(pags);
    if (r.vazio) return mostra('Nenhum lançamento no período', '<p>Li o extrato, mas ele só tem linhas de saldo. No banco, escolha um período maior, como o mês inteiro.</p>');
    if (!r.lancamentos.length) return mostra('Não reconheci este formato', `<p>Abri o PDF, mas não consegui separar data, nome e valor. Se o banco oferecer OFX ou CSV, use um deles.</p><p>Para o app aprender este formato, copie o modelo abaixo e envie para quem cuida do Finora. <b>Letras viram “a” e números viram “9”</b>, então nomes, valores e documentos não aparecem.</p><textarea class="retrato" readonly aria-label="Modelo do arquivo, sem os seus dados">${e(retratoPDF)}</textarea><div class="linha-bt"><button type="button" class="bt forte" data-acao="copiar-retrato">Copiar modelo</button></div>`);
    formImportar(); return false;
  }
  function enviarSenhaPDF(f) { if (!pdfEspera) return 'Escolha o arquivo de novo.'; return lerPDF(pdfEspera.nome, pdfEspera.bytes, f.get('senha').trim()); }
  function avisoPDF(p) {
    if (p.formato !== 'pdf') return '';
    const c = p.confere, partes = [];
    if (c && c.ok) partes.push(`<p class="bom"><b>${c.saldo ? 'O saldo final bate com o do PDF' : 'A soma bate com o total do PDF'}: ${R(c.dito)}.</b></p>`);
    else if (c) partes.push(`<p class="aviso"><b>A soma não bate com o PDF.</b> Li ${R(c.lido)} e o arquivo mostra ${R(c.dito)}. ${p.cartao ? 'Pode ser saldo de uma fatura anterior ou um lançamento que não consegui ler.' : 'Pode faltar algum lançamento.'} Confira a lista antes de importar.</p>`);
    else partes.push('<p class="aviso"><b>Não deu para conferir a soma deste PDF.</b> Compare a lista com o arquivo antes de importar.</p>');
    if (p.semSinal) partes.push(`<p class="aviso">${p.semSinal} ${p.semSinal > 1 ? 'lançamentos não dizem' : 'lançamento não diz'} se é entrada ou gasto, e ${p.semSinal > 1 ? 'ficaram' : 'ficou'} como entrada.</p>`);
    if (!c || !c.ok) partes.push('<p class="fraca pequena">A lista saiu errada? <button type="button" class="texto" data-acao="copiar-retrato">Copiar o modelo do arquivo</button>, sem os seus dados, para ajustar a leitura.</p>');
    return partes.join('');
  }
  function formMapa() {
    const l = pendenteImp.linhas.slice(0, 3), n = Math.max(0, ...pendenteImp.linhas.slice(0, 20).map(x => x.length));
    if (n < 2) return abrir('Não reconheci este arquivo', '<p>Ele não parece um extrato em PDF, OFX ou CSV.</p>');
    const op = (s) => Array.from({ length: n }, (_, i) => `<option value="${i}" ${i === s ? 'selected' : ''}>Coluna ${i + 1}: ${e((l.map(x => x[i]).find(Boolean) || 'vazia').slice(0, 24))}</option>`).join('');
    abrir('Onde está cada coisa?', `<p class="fraca">Não reconheci as colunas deste CSV. Indique as três.</p><form class="form" data-form="mapa"><label>Data<select name="data">${op(0)}</select></label><label>Descrição<select name="desc">${op(1)}</select></label><label>Valor<select name="valor">${op(n - 1)}</select></label><button class="bt forte">Continuar</button></form>`);
  }
  function aplicarMapa(f) {
    const r = N.lerCSV(pendenteImp.txt, { data: +f.get('data'), desc: +f.get('desc'), valor: +f.get('valor'), cred: -1, deb: -1, id: -1, parc: -1, cab: -1 });
    if (!r.lancamentos.length) return 'Com essas colunas não achei nenhum lançamento. Tente outras.';
    Object.assign(pendenteImp, r); setTimeout(formImportar); return false;
  }
  function formImportar() {
    const p = pendenteImp, l = p.lancamentos, ds = l.map(x => x.data).sort(), nm = N.semAcento(p.nome).toLowerCase();
    const pdf = p.formato === 'pdf', cart = pdf ? !!p.cartao : p.cartao || /fatura|cartao|credit/.test(nm), banco = pdf ? p.banco : /santander/.test(nm + p.txt.slice(0, 3000).toLowerCase()) ? 'santander' : /nubank|nu_|nu pagamentos/.test(nm + p.txt.slice(0, 3000).toLowerCase()) || /title/.test(p.txt.slice(0, 60)) ? 'nubank' : '';
    const casa = (n, t) => (t === 'cartao') === cart && (!banco || N.semAcento(n).toLowerCase().includes(banco));
    const outro = pdf && !banco, ex = outro ? null : S.contas.find(c => casa(c.nome, c.tipo)), nv = ex ? -1 : outro ? NOVAS.findIndex(x => x[0] === (cart ? 'Outro cartão' : 'Outra conta')) : Math.max(0, NOVAS.findIndex(x => casa(x[0], x[1])));
    const mf = /(\d{4}-\d{2})-\d{2}/.exec(p.nome);
    p.mesSugerido = p.vence ? p.vence.slice(0, 7) : mf ? mf[1] : null;
    abrir('Importar lançamentos', `<p><b>${l.length} lançamentos</b>, de ${ds[0].split('-').reverse().join('/')} a ${ds[ds.length - 1].split('-').reverse().join('/')}.</p>${avisoPDF(p)}
      <form class="form" data-form="importar"><label>De qual conta é este arquivo?<select name="conta" id="imp-conta">${S.contas.length ? `<optgroup label="Suas contas">${opConta(ex && ex.id)}</optgroup>` : ''}<optgroup label="Criar nova">${NOVAS.map((x, i) => `<option value="nova:${i}" ${i === nv ? 'selected' : ''}>${x[0]}</option>`).join('')}</optgroup></select></label><div id="imp-dono" hidden>${campoPessoa(V.pessoa || (S.titulares[0] || {}).id, 'De quem é esta conta?')}</div>
      <div id="imp-cartao" class="form" hidden><div class="par" id="imp-dias"><label>Dia em que fecha<input type="number" name="fecha" min="1" max="31"></label><label>Dia em que vence<input type="number" name="vence" min="1" max="31" value="${p.vence ? +p.vence.slice(8) : ''}"></label></div><label>Mês em que esta fatura vence<input type="month" name="mesFatura" value="${p.mesSugerido || ''}"></label><p class="fraca pequena" style="margin-top:-.6rem">Deixe em branco se o arquivo tiver mais de uma fatura.</p></div>
      <div><h3 style="font-size:1rem">Confira ${pdf ? 'a lista' : 'os sinais'}</h3><ul class="lista ${pdf ? 'conferir' : ''}" id="imp-amostra"></ul></div>
      <label class="marca-ok"><input type="checkbox" name="inverter" id="imp-inv"><span>Está trocado: o que é gasto aparece como entrada</span></label><button class="bt forte">Importar</button></form>`);
    atualizarImportar(true);
  }
  function atualizarImportar(trocouConta) {
    const v = $('#imp-conta').value, c = contaDe(v), cart = c ? c.tipo === 'cartao' : NOVAS[+v.split(':')[1]][1] === 'cartao', inv = $('#imp-inv');
    $('#imp-cartao').hidden = !cart; $('#imp-dono').hidden = !!c || !varias(); $('#imp-dias').hidden = !!(c && c.vence);
    if (trocouConta) inv.checked = cart && N.faturaInvertida(pendenteImp.lancamentos);
    $('#imp-amostra').innerHTML = (pendenteImp.formato === 'pdf' ? pendenteImp.lancamentos : pendenteImp.lancamentos.slice(0, 4)).map(x => { const val = inv.checked ? -x.valor : x.valor; return `<li><div class="item" style="min-height:2.6rem"><span class="n">${e(x.desc)}</span><span class="v ${val > 0 ? 'bom' : ''}">${val > 0 ? 'entrada' : 'gasto'} ${R(Math.abs(val))}</span>${pendenteImp.formato === 'pdf' ? `<small>${x.data.split('-').reverse().join('/')}${x.parcela ? `, parcela ${x.parcela.n}/${x.parcela.total}` : ''}</small>` : ''}</div></li>`; }).join('');
  }
  function confirmarImportacao(f) {
    const v = f.get('conta'); let c = contaDe(v);
    if (!c) { const [nome, tipo] = NOVAS[+v.split(':')[1]]; const dono = f.get('titular'); c = { id: N.novoId(), nome: dono ? `${nome} de ${nomeP(dono)}` : nome, tipo, banco: nome.split(' ')[0], ...(dono ? { titular: dono } : {}) }; S.contas.push(c); }
    if (c.tipo === 'cartao' && !c.vence) { c.fecha = +f.get('fecha') || null; c.vence = +f.get('vence') || null; }
    const l = N.prepararImportacao(S, pendenteImp.lancamentos, c, { inverter: !!f.get('inverter'), origem: pendenteImp.formato, mesFatura: c.tipo === 'cartao' && f.get('mesFatura') || null });
    const r = N.conciliar(S.tx.filter(t => t.conta === c.id), l);
    S.tx.push(...r.novos);
    const tt = [...new Set(r.novos.concat(r.atualizados, N.marcarTransferencias(S)))]; N.acharContas(S, hoje); salvarGeral(); salvarTx(tt);
    const ult = r.novos.map(t => t.data).filter(d => d <= hoje).sort().pop(); if (ult) ui.mes = ult.slice(0, 7);
    ui.tela = 'inicio'; pendenteImp = null;
    const ja = r.repetidos.length + r.atualizados.length;
    recado(`${r.novos.length} lançamentos importados${ja ? `, ${ja} já estavam aqui` : ''}.`);
  }

  // ---------- Open Finance ----------
  async function ponte(corpo, onde) {
    const t = await usuario.getIdToken();
    let r; try { r = await fetch(onde || '/api/pluggy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(corpo) }); } catch (x) { throw new Error('Sem conexão com a internet.'); }
    const j = await r.json().catch(() => null);
    if (!j) throw new Error(r.status === 404 ? 'A pasta api não foi publicada na Vercel.' : 'O servidor não respondeu direito (erro ' + r.status + ').');
    if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status);
    return j;
  }
  const ehSeguro = () => `<details class="seguro"><summary>É seguro conectar?</summary><ul>
      <li><b>Quem faz a ligação.</b> A Pluggy, empresa autorizada pelo Banco Central. Ela busca os dados no banco e o Finora lê de lá.</li>
      <li><b>Senha do banco.</b> Você autoriza no app ou site do próprio banco. Se pedirem a senha em outro lugar, não continue.</li>
      <li><b>O que é compartilhado.</b> Saldos, lançamentos, cartões, investimentos e dados de cadastro, conforme o que você autorizar no banco.</li>
      <li><b>O que o Finora faz.</b> Só lê. Não faz Pix nem pagamento.</li>
      <li><b>Quem mais pode ver.</b> Outros usuários não veem seus dados. Quem administra este Finora tem acesso ao banco de dados.</li>
      <li><b>Se mudar de ideia.</b> Cancele quando quiser, no app do banco ou no Meu Pluggy.</li></ul>
      <p>Pesquise e decida: <a href="https://www.bcb.gov.br/meubc/encontreinstituicao" target="_blank" rel="noopener">consulta de empresas no Banco Central</a> e <a href="https://www.pluggy.ai/docs/politica-de-privacidade.pdf" target="_blank" rel="noopener">política de privacidade da Pluggy</a>.</p></details>`;
  const semConectar = () => `<div class="sem-conectar"><p><b>Prefere não conectar?</b> Baixe o extrato no app do banco, em PDF, OFX ou CSV, e importe aqui. Nada passa pela Pluggy, mas você precisa repetir quando quiser atualizar.</p><button type="button" class="bt" data-acao="importar">Importar extrato</button></div>`;
  function formConectar() {
    if (loja.tipo !== 'nuvem') return abrir('Conectar banco', `<p>A conexão automática funciona quando você entra com sua conta no Finora publicado.</p><p>Enquanto isso, você já pode usar o app com arquivo PDF, OFX ou CSV.</p><div class="linha-bt"><button class="bt forte" data-acao="importar">Importar PDF, OFX ou CSV</button></div>`);
    if (!S.titulares.length) return formChaves();
    abrir('Conectar banco', `<ol class="passos"><li>Em <a href="https://meu.pluggy.ai" target="_blank" rel="noopener">meu.pluggy.ai</a>, conecte o banco.</li><li>Em “Acesso à API”, libere essa conexão.</li><li>Copie o Item ID do banco e cole aqui.</li></ol><form class="form" data-form="conectar"><label>Banco<input name="banco" list="bancos" required maxlength="30"><datalist id="bancos"><option>Nubank<option>Santander<option>Itaú<option>Bradesco<option>Inter<option>Caixa<option>Banco do Brasil</datalist></label><label>Item ID<input name="itemId" required autocomplete="off" spellcheck="false" placeholder="00000000-0000-0000-0000-000000000000"></label><button class="bt forte">Conectar</button></form><p class="fraca pequena">Chaves cadastradas: ${e(S.titulares.map(t => t.nome).join(' e '))}. O banco é de outra pessoa? <button class="texto" data-acao="chaves">Adicionar as chaves dela</button></p>${ehSeguro()}${semConectar()}`);
  }
  function formChaves(t) {
    if (loja.tipo !== 'nuvem') return formConectar();
    const outra = S.titulares.length > 0;
    abrir(t ? 'Trocar chaves' : outra ? 'Adicionar pessoa' : 'Suas chaves do Meu Pluggy', `${t ? `<p class="fraca">De ${e(t.nome)}. Use quando gerar um Client Secret novo. Os bancos conectados continuam.</p>` : `${ehSeguro()}<ol class="passos"><li>${outra ? 'A pessoa cria a própria conta' : 'Crie sua conta'} em <a href="https://meu.pluggy.ai" target="_blank" rel="noopener">meu.pluggy.ai</a>, com o próprio CPF, e ${outra ? 'conecta' : 'conecte'} os bancos.</li><li>Em “Acesso à API”, ative e selecione os bancos.</li><li>Copie o Client ID e o Client Secret e cole aqui. É uma vez só.</li></ol>`}
      <form class="form" data-form="chaves" data-id="${t ? e(t.id) : ''}" autocomplete="off">${t ? '' : `<label>Nome completo do titular, como aparece no extrato<input name="nome" required maxlength="80" value="${outra ? '' : e((S.config.nome || '').split(/[,;]/)[0].trim())}"></label>`}<label>Client ID<input name="clientId" required autocomplete="off" spellcheck="false" placeholder="00000000-0000-0000-0000-000000000000"></label><label>Client Secret<input type="password" name="clientSecret" required autocomplete="new-password"></label><button class="bt forte">Salvar chaves</button></form>
      <p class="fraca pequena">As chaves são criptografadas antes de serem guardadas e só funcionam no seu login. O Finora usa as chaves apenas para ler lançamentos.</p>${t ? '' : semConectar()}`);
  }
  async function enviarChaves(f, id) {
    const r = await ponte({ acao: 'chaves', clientId: f.get('clientId').trim(), clientSecret: f.get('clientSecret').trim() });
    const t = S.titulares.find(x => x.id === id);
    if (t) { t.selo = r.selo; t.final = r.final; await salvarGeral(); recado('Chaves trocadas.'); setTimeout(() => sincronizar(false)); return; }
    if (S.titulares.some(x => x.final === r.final)) return 'Estas chaves já estão cadastradas.';
    S.titulares.push({ id: N.novoId(), nome: f.get('nome').trim().replace(/[,;]/g, ' '), selo: r.selo, final: r.final });
    salvarTx(reclassificar()); await salvarGeral(); desenhar(); setTimeout(formConectar); return false;
  }
  // Quem usava as chaves na Vercel: traz para dentro do Finora uma única vez, sem precisar colar de novo
  async function trazerChavesAntigas() {
    if (S.titulares.length || !S.conexoes.length) return;
    const r = await ponte({ acao: 'migrar' }); if (!r.selo || S.titulares.length) return;
    const t = { id: N.novoId(), nome: (S.config.nome || '').split(/[,;]/)[0].trim() || (usuario && usuario.displayName) || 'Titular', selo: r.selo, final: r.final };
    S.titulares.push(t); S.conexoes.forEach(c => { c.titular = t.id; }); await salvarGeral();
  }
  const donosDe = (id) => { const l = S.titulares.filter(t => t.id === id); return l.length ? l : [...S.titulares]; };
  const problema = (r) => r.erro === 'USER_AUTHORIZATION_EXPIRED' || r.status === 'LOGIN_ERROR' ? 'A autorização venceu ou foi cancelada. Renove em meu.pluggy.ai.' : null;
  async function enviarConexao(f) {
    const itemId = f.get('itemId').trim().toLowerCase(), banco = f.get('banco').trim();
    if (S.conexoes.some(c => c.id === itemId)) return 'Esta conexão já está no app.';
    const donos = [...S.titulares], r = await ponte({ acao: 'conexao', itemId, selos: donos.map(t => t.selo) });
    r.dono = (donos[r.titular] || {}).id || null;
    if (problema(r)) return problema(r);
    if (!r.contas.length) return 'A conexão existe, mas o banco ainda não liberou nenhuma conta. Espere alguns minutos e tente de novo.';
    pendenteCon = { itemId, banco, r };
    const usadas = new Set(S.conexoes.flatMap(c => Object.values(c.mapa)));
    setTimeout(() => abrir('O que veio do ' + banco, `<p class="fraca pequena">Se você já importou arquivo de alguma destas contas, ligue as duas para não repetir.</p><form class="form" data-form="vincular">${r.contas.map((c, i) => { const op = S.contas.filter(x => x.tipo === c.tipo && !usadas.has(x.id) && !x.id.startsWith('dinheiro')), sug = op.find(x => N.semAcento(x.nome).toLowerCase().includes(N.semAcento(banco).toLowerCase())); return `<label>${c.tipo === 'cartao' ? 'Cartão' : 'Conta'}: ${e(c.nome)}${c.final ? ', final ' + e(c.final) : ''}<select name="c${i}"><option value="nova">Adicionar como nova</option>${op.map(x => `<option value="${e(x.id)}" ${x === sug ? 'selected' : ''}>É a mesma que ${e(x.nome)}</option>`).join('')}<option value="fora">Não trazer</option></select></label>`; }).join('')}<button class="bt forte">Trazer lançamentos</button></form>`));
    return false;
  }
  function enviarVinculo(f) {
    const { itemId, banco, r } = pendenteCon, esc = r.contas.map((c, i) => f.get('c' + i)), mapa = {};
    const ligadas = esc.filter(x => x !== 'nova' && x !== 'fora');
    if (new Set(ligadas).size !== ligadas.length) return 'Duas contas do banco foram ligadas à mesma conta do app. Escolha uma para cada.';
    if (esc.every(x => x === 'fora')) return 'Escolha pelo menos uma conta para trazer.';
    r.contas.forEach((c, i) => {
      if (esc[i] === 'fora') return;
      let k = contaDe(esc[i]);
      if (!k) { const mesmas = r.contas.filter(x => x.tipo === c.tipo).length > 1; k = { id: N.novoId(), tipo: c.tipo, banco, nome: `${banco} ${c.tipo === 'cartao' ? 'cartão' : 'conta'}${mesmas && c.final ? ' ' + c.final : ''}` }; S.contas.push(k); }
      if (r.dono) k.titular = r.dono;
      mapa[c.id] = k.id;
    });
    S.conexoes.push({ id: itemId, banco, mapa, titular: r.dono, ultima: null }); pendenteCon = null; salvarGeral(); ui.tela = 'inicio';
    setTimeout(() => sincronizar(false));
  }
  async function sincronizar(calado) {
    if (ui.sinc || !loja || loja.tipo !== 'nuvem' || !S.conexoes.length) return;
    const dono = loja; ui.sinc = true; if (!$('#janela').open) desenhar();
    let novos = 0, erros = 0;
    try { await trazerChavesAntigas(); } catch (x) { console.warn(x.message); } // se falhar, as chaves antigas continuam valendo
    if (loja !== dono) return;
    for (const { id } of [...S.conexoes]) {
      let con = S.conexoes.find(c => c.id === id); if (!con) continue;
      try {
        const donos = donosDe(con.titular), r = await ponte({ acao: 'conexao', itemId: id, selos: donos.map(t => t.selo) }), quem = donos[r.titular] || {};
        const pr = problema(r); if (pr) throw new Error(pr);
        const d = new Date(); d.setDate(d.getDate() - (con.ultima ? 60 : 365)); const desde = d.toLocaleDateString('en-CA');
        const pacotes = [];
        for (const c of r.contas) if (con.mapa[c.id]) pacotes.push([c, (await ponte({ acao: 'lancamentos', selo: quem.selo, contaId: c.id, cartao: c.tipo === 'cartao', desde })).lancamentos]);
        if (loja !== dono) return;
        con = S.conexoes.find(c => c.id === id); if (!con) continue; // os dados podem ter sido recarregados durante a busca
        const salvar = new Set();
        for (const [c, lista] of pacotes) {
          const k = contaDe(con.mapa[c.id]); if (!k) continue;
          if (c.saldo != null) k.saldo = c.saldo;
          if (c.tipo === 'cartao') { if (c.fecha) k.fecha = c.fecha; if (c.vence) k.vence = c.vence; }
          const a = N.aplicarPluggy(S, k, lista, desde);
          novos += a.novos.length; a.novos.concat(a.atualizados).forEach(t => salvar.add(t)); await apagarTx(a.removidos);
        }
        N.marcarTransferencias(S).forEach(t => salvar.add(t)); N.acharContas(S, hoje);
        if (quem.id) con.titular = quem.id; con.ultima = new Date().toISOString(); con.atualizadoEm = r.atualizadoEm; con.venceEm = r.venceEm; if (r.invest) con.invest = r.invest; delete con.erro;
        await salvarTx([...salvar]);
      } catch (x) { if (loja !== dono) return; erros++; con = S.conexoes.find(c => c.id === id); if (con) con.erro = x.message; }
      await salvarGeral();
    }
    ui.sinc = false; if (!$('#janela').open) desenhar();
    if (!$('#janela').open) aoAbrir();
    if (!calado || novos) recado(erros ? 'Algum banco não atualizou. Veja o aviso no topo.' : novos ? `${novos} lançamentos novos do banco.` : 'Tudo em dia. Nenhum lançamento novo.');
  }

  // ---------- Cópia de segurança ----------
  function baixar(nome, txt, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  async function restaurar(arq) {
    let d; try { d = JSON.parse(await arq.text()); } catch (x) { d = null; }
    const ok = d && Array.isArray(d.contas) && Array.isArray(d.tx) && d.tx.every(t => t && typeof t.id === 'string' && typeof t.desc === 'string' && typeof t.valor === 'number' && isFinite(t.valor) && N.ehData(t.data));
    if (!ok) return recado('Este arquivo não é uma cópia deste app.');
    confirmar('Restaurar cópia', `A cópia tem ${d.tx.length} lançamentos. Ela substitui tudo o que está no app agora.`, 'Substituir tudo', async () => { const { tx, ...g } = d; await loja.limpar(); S = { ...D.completar(g), tx }; await salvarGeral(); await salvarTx(tx); recado('Cópia restaurada.'); desenhar(); });
  }
  let aoConfirmar = null;
  function confirmar(t, txt, bt, fn) { aoConfirmar = fn; abrir(t, `<p>${e(txt)}</p><div class="linha-bt"><button class="bt perigo" data-acao="confirmado">${e(bt)}</button><button class="bt" data-acao="fechar">Cancelar</button></div>`); }

  // ---------- Ações ----------
  function trocarPessoa(id) { ui.pessoa = id; ui.conta = ''; ui.limite = 80; try { localStorage.setItem('financas-pessoa', id); } catch (x) { /* ok */ } desenhar(); }
  const ACOES = {
    ir(b) { ui.tela = b.dataset.tela; ui.cat = ''; ui.busca = ''; ui.conta = ''; ui.limite = 80; desenhar(); scrollTo(0, 0); $('#tela').focus({ preventScroll: true }); },
    mes(b) { ui.mes = N.somaMes(ui.mes, +b.dataset.n); ui.busca = ''; ui.limite = 80; desenhar(); },
    olho() { ui.oculto = !ui.oculto; try { localStorage.setItem('financas-oculto', ui.oculto ? '1' : '0'); } catch (x) { /* ok */ } desenhar(); },
    pessoa(b) { trocarPessoa(b.dataset.id); const n = [...document.querySelectorAll('.pessoas button')].find(x => x.dataset.id === b.dataset.id); if (n) n.focus({ preventScroll: true }); },
    'editar-pessoa'(b) { formPessoa(S.titulares.find(t => t.id === b.dataset.id)); },
    'ver-cat'(b) { ui.tela = 'gastos'; ui.cat = b.dataset.cat; ui.limite = 80; desenhar(); scrollTo(0, 0); },
    grupo(b) { ui.grupo = ui.grupo === b.dataset.g ? '' : b.dataset.g; desenhar(); const n = $(`.gr[data-g="${b.dataset.g}"]`); if (n) n.focus({ preventScroll: true }); },
    reserva: formReserva, guardar: formGuardar,
    'mais-limite'() { $('#limites').insertAdjacentHTML('beforeend', linhaLimite('', 0)); $('#limites .lim:last-child select').focus(); },
    'tirar-limite'(b) { b.closest('.lim').remove(); },
    'mais-linhas'() { ui.limite += 150; $('#lista').innerHTML = listaTx(); },
    analise: verAnalise,
    limitar(b) { const c = b.dataset.cat, v = +b.dataset.valor; S.limites[c] = v; salvarGeral(); recado(`Limite de ${N.categoria(S, c).nome}: ${R(v)} por mês.`); b.outerHTML = `<span class="bom"><b>Limite de ${R(v)} criado.</b></span>`; desenhar(); $('#janela').addEventListener('close', () => setTimeout(() => convidarAvisos(true).catch(x => console.warn(x.message))), { once: true }); },
    async 'copiar-retrato'(b) { try { await navigator.clipboard.writeText(retratoPDF); b.textContent = 'Copiado'; } catch (x) { const c = $('.retrato'); if (!c) return recado('Não consegui copiar neste navegador.'); c.focus(); c.select(); b.textContent = 'Selecionado: copie'; } },
    'da-casa'(b) { const t = S.tx.find(x => x.id === b.dataset.id); if (t) formDaCasa(t); },
    'da-casa-ok'(b) {
      const t = S.tx.find(x => x.id === b.dataset.id), n = nomeNoPix(t).replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim(), p = S.titulares.find(x => x.id === b.dataset.p), k = N.chave(t.desc);
      S.regras = S.regras.filter(r => N.chave(r.chave) !== k); t.categoria = 'transferencia'; t.catManual = true; delete t.ignorar;
      if (n.split(' ').length >= 2) { if (p) p.nomes = [...new Set([...(p.nomes || []), n])]; else S.config.nome = [S.config.nome, n].filter(Boolean).join(', '); } else if (k.length >= 3) S.regras.push({ chave: k, categoria: 'transferencia' });
      const l = reclassificar(); salvarTx([t, ...l.filter(x => x !== t)]); salvarGeral(); fechar(); desenhar(); const q = l.filter(x => x !== t && x.categoria === 'transferencia').length;
      recado(q ? `Feito. Mais ${q} com este nome também ${q > 1 ? 'deixaram' : 'deixou'} de contar.` : 'Feito. Este Pix deixou de contar como gasto.');
    },
    posso() { formPosso(); }, 'resumo-semana'() { verSemana(); },
    avulsa(b) { formAvulsa(S.compromissos.find(c => c.id === b.dataset.id)); },
    'apagar-avulsa'(b) { S.compromissos = S.compromissos.filter(c => c.id !== b.dataset.id); delete S.baixas['c:' + b.dataset.id]; salvarGeral(); fechar(); desenhar(); recado('Conta removida.'); },
    paguei(b) { responderSim(b.dataset.k); }, 'paguei-outro'(b) { formPagar(contaK(b.dataset.k)); }, 'nao-paguei'(b) { formAdiar(contaK(b.dataset.k)); },
    'adiar-dias'(b) { adiarPara(b.dataset.k, N.somaDias(hoje, +b.dataset.n)); },
    'foi-este'(b) { const x = contaK(b.dataset.k), t = S.tx.find(y => y.id === b.dataset.id); if (!x || !t) return; N.ligarPagamento(S, x, t); salvarGeral(); salvarTx([t]); fechar(); desenhar(); recado(`${x.nome}: paga em ${diaCurto(t.data)}.`); proximaPergunta(); },
    'nao-vou'(b) { S.baixas[b.dataset.k] = { s: 'nao' }; salvarGeral(); fechar(); desenhar(); recado('Certo, não pergunto mais sobre esta.'); proximaPergunta(); },
    'pago-ok'() { fechar(); proximaPergunta(); },
    'pago-corrigir'(b) { const x = desfazerPago(b.dataset.k); if (x) formPagar(x); },
    'pago-desfazer'(b) { desfazerPago(b.dataset.k); fechar(); desenhar(); recado('Desfeito. A conta voltou para a lista.'); },
    'ver-cat-analise'(b) { fechar(); ui.mes = hoje.slice(0, 7); ACOES['ver-cat'](b); },
    novo: formNovo, fechar, limites: formLimites, renda: formRenda, conectar: formConectar,
    chaves(b) { formChaves(S.titulares.find(t => t.id === b.dataset.id)); },
    'tirar-chaves'(b) { const t = S.titulares.find(x => x.id === b.dataset.id), n = S.conexoes.filter(c => c.titular === t.id).length; confirmar('Remover chaves', `O Finora apaga as chaves de ${t.nome}${n ? ` e para de buscar ${n} banco${n > 1 ? 's' : ''}` : ''}. Os lançamentos que já vieram continuam aqui.`, 'Remover', () => { S.titulares = S.titulares.filter(x => x.id !== t.id); S.contas.concat(S.recorrentes, S.parcelamentos).forEach(x => { if (x.titular === t.id) x.titular = null; }); S.conexoes = S.conexoes.filter(c => c.titular !== t.id); salvarGeral(); recado('Chaves removidas.'); desenhar(); }); },
    editar(b) { const t = S.tx.find(x => x.id === b.dataset.id); if (t) formTx(t); },
    recorrente(b) { formRec(S.recorrentes.find(r => r.id === b.dataset.id), b.dataset.tipo); },
    parcela(b) { formParc(S.parcelamentos.find(r => r.id === b.dataset.id)); },
    conta(b) { formConta(contaDe(b.dataset.id)); },
    'apagar-tx'(b) { const l = S.tx.filter(t => t.id === b.dataset.id); S.tx = S.tx.filter(t => !l.includes(t)); apagarTx(l); fechar(); desenhar(); recado('Lançamento apagado.'); },
    'apagar-rec'(b) { const r = S.recorrentes.find(x => x.id === b.dataset.id); S.recorrentes = S.recorrentes.filter(x => x !== r); if (r && r.chave) S.naoRecorrentes.push(r.chave); salvarGeral(); fechar(); desenhar(); recado('Removido da previsão.'); },
    'apagar-parc'(b) { S.parcelamentos = S.parcelamentos.filter(x => x.id !== b.dataset.id); salvarGeral(); fechar(); desenhar(); recado('Parcela removida.'); },
    'apagar-regra'(b) { S.regras.splice(+b.dataset.i, 1); salvarGeral(); desenhar(); },
    'apagar-cat'(b) { const id = b.dataset.id; S.categorias = S.categorias.filter(c => c.id !== id); S.regras = S.regras.filter(r => r.categoria !== id); delete S.limites[id]; const l = S.tx.filter(t => t.categoria === id); l.forEach(t => { delete t.catManual; t.categoria = N.classificar(S, t, contaDe(t.conta)); }); salvarTx(l); salvarGeral(); desenhar(); recado('Categoria apagada. Os lançamentos voltaram para a categoria automática.'); },
    'apagar-conta'(b) { const id = b.dataset.id, l = S.tx.filter(t => t.conta === id); confirmar('Apagar conta', `Vai apagar ${contaDe(id).nome} e ${l.length} lançamentos dela. Não dá para desfazer.`, 'Apagar', () => { S.tx = S.tx.filter(t => t.conta !== id); S.contas = S.contas.filter(c => c.id !== id); S.conexoes.forEach(c => Object.keys(c.mapa).forEach(k => { if (c.mapa[k] === id) delete c.mapa[k]; })); apagarTx(l); salvarGeral(); recado('Conta apagada.'); desenhar(); }); },
    'sim-rec'(b) { const s = N.sugerirRecorrentes(V, hoje).find(x => x.chave === b.dataset.chave && (x.titular || '') === b.dataset.titular); if (s) { S.recorrentes.push({ id: N.novoId(), nome: s.nome, valor: s.valor, dia: s.dia, tipo: s.tipo, chave: s.chave, ...(s.titular ? { titular: s.titular } : {}) }); salvarGeral(); desenhar(); recado(s.nome + ' entrou na previsão.'); } },
    'nao-reconheco'(b) {
      const s = N.sugerirRecorrentes(V, hoje).find(x => x.chave === b.dataset.chave && (x.titular || '') === b.dataset.titular); if (!s) return;
      S.naoRecorrentes.push(s.chave); salvarGeral(); desenhar();
      abrir('Cobrança que você não reconhece', `<p>Estas são as cobranças de <b>${e(s.nome)}</b>:</p><ul class="lista">${s.cobrancas.map(c => `<li><div class="item"><span class="n">${e(c.desc)}</span><span class="v">${R(c.valor)}</span><small>${c.data.split('-').reverse().join('/')}</small><small>${e(contaCurta(contaDe(c.conta)))}</small></div></li>`).join('')}</ul>
        <h3>O que fazer</h3><ul class="passos"><li>Procure o nome no seu e-mail. Às vezes é uma assinatura com outro nome, de um teste grátis que virou pago.</li><li>Pergunte a quem usa o mesmo cartão ou a mesma conta.</li><li>Se ninguém reconhecer, fale com o banco pelo app ou telefone oficial: peça para contestar as cobranças e, se for no cartão, para bloquear e trocar o cartão.</li></ul><p class="fraca pequena">Ela saiu desta lista e não entra na previsão. Os lançamentos continuam nos seus gastos.</p>`);
    },
    'nao-rec'(b) { S.naoRecorrentes.push(b.dataset.chave); salvarGeral(); desenhar(); },
    importar() { escolherArquivo('.pdf,.ofx,.csv,.txt,.qfx,application/pdf', (a) => lerArquivo(a).catch(x => { console.error(x); recado('Não consegui ler este arquivo.'); })); },
    sincronizar() { sincronizar(false); },
    desconectar(b) { confirmar('Desconectar banco', 'O app para de buscar lançamentos. O que já veio continua aqui. Para cancelar também a autorização, faça isso em meu.pluggy.ai.', 'Desconectar', () => { S.conexoes = S.conexoes.filter(c => c.id !== b.dataset.id); salvarGeral(); recado('Banco desconectado.'); desenhar(); }); },
    confirmado() { const f = aoConfirmar; aoConfirmar = null; fechar(); if (f) Promise.resolve(f()).catch(falhou); },
    backup() { baixar(`financas-copia-${hoje}.json`, JSON.stringify(S), 'application/json'); },
    restaurar() { escolherArquivo('.json', restaurar); },
    csv() { const q = (s) => { s = String(s); if (/^[=+@\t\r]/.test(s) || /^-\D/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; baixar(`financas-${hoje}.csv`, '\uFEFFData;Descrição;Valor;Categoria;Conta;Parcela\r\n' + [...S.tx].sort((a, b) => a.data.localeCompare(b.data)).map(t => [t.data.split('-').reverse().join('/'), q(t.nome || t.desc), t.valor.toFixed(2).replace('.', ','), q(N.categoria(S, t.categoria).nome), q((contaDe(t.conta) || {}).nome || ''), t.parcela ? q(`${t.parcela.n} de ${t.parcela.total}`) : ''].join(';')).join('\r\n'), 'text/csv;charset=utf-8'); },
    limpar() { if (loja.tipo === 'exemplo') return ACOES['sair-exemplo'](); confirmar('Apagar tudo', `Vai apagar ${S.tx.length} lançamentos, contas, parcelas e ajustes. Não dá para desfazer.`, 'Apagar tudo', async () => { await loja.limpar(); S = { ...D.vazio(), tx: [] }; ui.tela = 'inicio'; desenhar(); recado('Tudo apagado.'); }); },
    exemplo() { antesExemplo = { S, loja }; loja = D.memoria(); S = window.gerarExemplo(hoje); ui.tela = 'inicio'; ui.mes = hoje.slice(0, 7); desenhar(); scrollTo(0, 0); },
    'sair-exemplo'() { ({ S, loja } = antesExemplo); antesExemplo = null; ui.tela = 'inicio'; desenhar(); },
    async sair() { try { await desligarAparelho(); } catch (x) { console.warn(x.message); } if (loja) loja.parar(); firebase.auth().signOut(); }
  };
  document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-acao]'); if (b && ACOES[b.dataset.acao]) ACOES[b.dataset.acao](b); });
  const balao = document.createElement('div'); balao.id = 'balao'; balao.hidden = true; balao.setAttribute('aria-hidden', 'true'); document.body.append(balao);
  function mostrarBalao(el) {
    if (!el) { balao.hidden = true; return; }
    balao.textContent = el.dataset.dica; balao.hidden = false;
    const r = el.getBoundingClientRect(), w = balao.offsetWidth, h = balao.offsetHeight, cima = r.top > h + 16;
    balao.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; balao.style.top = (cima ? r.top - h - 8 : r.bottom + 8) + 'px';
  }
  if (matchMedia('(hover: hover)').matches) document.addEventListener('mouseover', (ev) => mostrarBalao(ev.target.closest && ev.target.closest('[data-dica]')));
  document.addEventListener('focusin', (ev) => mostrarBalao(ev.target.matches('[data-dica]:focus-visible') ? ev.target : null));
  document.addEventListener('focusout', () => mostrarBalao(null)); document.addEventListener('click', () => mostrarBalao(null)); document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') mostrarBalao(null); }); addEventListener('scroll', () => mostrarBalao(null), true);
  document.addEventListener('submit', async (ev) => {
    const fm = ev.target.closest('form[data-form]'); if (!fm) return; ev.preventDefault(); if (fm.id === 'posso') return;
    const bt = $('button:not([type=button])', fm), naJanela = !!fm.closest('dialog'); bt.disabled = true;
    let r; try { r = await ENVIOS[fm.dataset.form](new FormData(fm), fm.dataset.id); } catch (x) { console.error(x); r = x.message; }
    bt.disabled = false;
    if (typeof r === 'string') { let p = $('.erro', fm); if (!p) { p = document.createElement('p'); p.className = 'erro ruim'; p.setAttribute('role', 'alert'); bt.before(p); } p.textContent = r; return; }
    if (r === false) return; // a próxima janela já está abrindo
    if (naJanela) fechar(); desenhar();
    if (fm.dataset.form === 'novo') mostrarAlertas();
    if (fm.dataset.form === 'limites' || (['avulsa', 'rec', 'parc'].includes(fm.dataset.form) && $('[name=perguntar]', fm).checked)) convidarAvisos(true).catch(x => console.warn(x.message));
  });
  document.addEventListener('input', (ev) => { if (ev.target.form && ev.target.form.id === 'posso') respostaPosso(); if (ev.target.id === 'busca') { ui.busca = ev.target.value; ui.limite = 80; $('#lista').innerHTML = listaTx(); } });
  document.addEventListener('change', (ev) => {
    const a = ev.target;
    if (a.id === 'ver-senha') $('[name=senha]', a.form).type = a.checked ? 'text' : 'password';
    else if (a.name === 'categoria' && $('.entra', a.form)) $('.entra', a.form).textContent = entra(a.value);
    else if (a.id === 'ck-semana') { S.config.semResumo = !a.checked; salvarGeral(); recado(a.checked ? 'Resumo aos domingos ligado.' : 'Resumo aos domingos desligado.'); }
    else if (a.id === 'f-conta') { ui.conta = a.value; $('#lista').innerHTML = listaTx(); }
    else if (a.id === 'f-pessoa') trocarPessoa(a.value);
    else if (a.id === 'f-cat') { ui.cat = a.value; desenhar(); }
    else if (a.id === 'imp-conta') atualizarImportar(true); else if (a.id === 'imp-inv') atualizarImportar(false);
  });
  $('#janela').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget) fechar(); });
  addEventListener('dragover', ev => ev.preventDefault());
  addEventListener('drop', ev => { ev.preventDefault(); const a = ev.dataTransfer.files[0]; if (a && S) lerArquivo(a).catch(() => recado('Não consegui ler este arquivo.')); });

  // ---------- Instalar no aparelho ----------
  const UA = navigator.userAgent, ehIOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), ehAndroid = /Android/.test(UA);
  const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let convite = null; // o Android e o computador entregam este convite; o iPhone não tem, lá a pessoa adiciona pelo menu
  const COMPARTILHAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
  const passosIOS = () => `<ol class="passos"><li>Toque em <b>Compartilhar</b> ${COMPARTILHAR} no navegador. Se não aparecer, toque antes nos três pontos.</li><li>Escolha <b>Adicionar à Tela de Início</b>.</li><li>Toque em <b>Adicionar</b>.</li></ol>`;
  function adiado() { try { return Date.now() < +localStorage.getItem('financas-instalar-depois'); } catch (x) { return false; } }
  function mostrarInstalar() {
    const el = $('#instalar'), ve = !instalado() && !adiado() && (ehIOS || (ehAndroid && !!convite));
    el.hidden = !ve; document.body.classList.toggle('com-convite', ve);
    if (ve) el.innerHTML = `<img src="icons/icone-192.png" alt="" width="48" height="48"><div><b>Instale o Finora no celular</b><p>Abre em tela cheia, direto da tela inicial.</p></div><div class="linha-bt"><button class="bt" data-acao="instalar-depois">Agora não</button><button class="bt forte" data-acao="instalar">${ehIOS ? 'Ver como' : 'Instalar'}</button></div>`;
  }
  Object.assign(ACOES, {
    async instalar() {
      if (convite) { const c = convite; convite = null; c.prompt(); const r = await c.userChoice; if (r.outcome !== 'accepted') ACOES['instalar-depois'](); else mostrarInstalar(); return; }
      abrir('Instalar o Finora', ehIOS ? passosIOS() : `<p>${ehAndroid ? 'Abra o menu do navegador (três pontos) e escolha “Instalar app” ou “Adicionar à tela inicial”.' : 'No Chrome ou no Edge, clique no ícone de instalar que aparece na barra de endereço.'}</p><p class="fraca">Se a opção não aparecer, o Finora já pode estar instalado neste aparelho.</p>`);
    },
    'instalar-depois'() { try { localStorage.setItem('financas-instalar-depois', Date.now() + 7 * 864e5); } catch (x) { /* ok */ } $('#instalar').hidden = true; document.body.classList.remove('com-convite'); }
  });
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); convite = ev; mostrarInstalar(); });
  addEventListener('appinstalled', () => { convite = null; $('#instalar').hidden = true; document.body.classList.remove('com-convite'); recado('Finora instalado. Abra pelo ícone na tela inicial.'); });
  mostrarInstalar();

  // ---------- Já pagou? ----------
  const contaK = (k) => N.agenda(S, hoje).find(x => x.k === k);
  let fila = []; // perguntas que faltam nesta abertura do app
  function proximaPergunta() { while (fila.length) { const x = contaK(fila.shift()); if (x) return setTimeout(() => formPergunta(x)); } }
  const quandoTxt = (x) => x.quando === hoje ? (x.adiada ? 'Você disse que pagaria hoje.' : 'Vence hoje.') : `${x.adiada ? 'Você disse que pagaria em' : 'Era para'} ${diaCurto(x.quando)}.`;
  function formPergunta(x) {
    abrir(`Você já pagou ${x.nome}?`, `<p class="valor-conta"><b>${R(x.valor)}</b> <span class="fraca">${quandoTxt(x)}</span></p><div class="linha-bt"><button class="bt forte" data-acao="paguei" data-k="${e(x.k)}">Já paguei</button><button class="bt" data-acao="nao-paguei" data-k="${e(x.k)}">Ainda não</button></div><button class="texto" data-acao="paguei-outro" data-k="${e(x.k)}">Paguei outro valor ou em outro dia</button>`);
  }
  const contaPadrao = (x) => (x.ref.conta && contaDe(x.ref.conta) && x.ref.conta) || (S.contas.length === 1 && S.contas[0].id) || (S.contas.length ? '' : x.ref.titular ? 'dinheiro-' + x.ref.titular : 'dinheiro');
  function responderSim(k) {
    const x = contaK(k); if (!x) { fechar(); return recado('Esta conta já foi respondida.'); }
    if (!N.soManual(S)) return formQual(x); // com banco ou extrato, o pagamento pode já estar aqui com outro nome
    const conta = contaPadrao(x); if (!conta) return formPagar(x); // com mais de uma conta, pergunta de onde saiu só na primeira vez
    pagou(x, { data: hoje, valor: x.valor, conta });
  }
  function formQual(x) {
    const l = N.candidatos(V.pessoa ? { ...V, baixas: S.baixas } : S, x);
    abrir(`Qual foi o pagamento de ${x.nome}?`, `${l.length ? `<p class="fraca">Escolha, e nos próximos meses o app reconhece sozinho.</p><ul class="lista">${l.map(t => `<li><button class="item" data-acao="foi-este" data-k="${e(x.k)}" data-id="${e(t.id)}"><span class="n">${e(N.titulo(N.nomeLimpo(t)))}</span><span class="v">${R(-t.valor)}</span><small>${diaCurto(t.data)}</small><small>${e(contaCurta(contaDe(t.conta)))}</small></button></li>`).join('')}</ul>` : '<p>Não achei nos seus gastos um pagamento com valor e data parecidos.</p>'}<p class="fraca pequena" style="margin-top:1rem">Se pagou por um banco conectado e ainda não apareceu, espere: a conta some quando o pagamento chegar. Registrar à mão pode contar duas vezes.</p><div class="linha-bt"><button class="bt" data-acao="paguei-outro" data-k="${e(x.k)}">Paguei em dinheiro ou por outra conta</button></div>`);
  }
  function formPagar(x) {
    if (!x) return recado('Esta conta já foi respondida.');
    abrir(`Pagamento de ${x.nome}`, `<form class="form" data-form="pagar" data-id="${e(x.k)}"><div class="par">${campoV('valor', 'Quanto pagou', x.valor)}<label>Dia em que pagou<input type="date" name="data" max="${hoje}" value="${hoje}" required></label></div><label>Saiu de onde<select name="conta">${opContaDinheiro(contaPadrao(x))}</select></label><button class="bt forte">Registrar pagamento</button></form>`);
  }
  function pagou(x, op) {
    const c = garantirConta(op.conta), t = N.registrarPagamento(S, x, { ...op, conta: c.id }); salvarGeral(); salvarTx([t]); desenhar();
    abrir('Entrou nos gastos', `<p><b>${e(x.nome)}</b>: ${R(-t.valor)}, em ${diaCurto(t.data)}, de ${e(c.nome)}. Categoria: ${e(N.categoria(S, t.categoria).nome)}.</p><div class="linha-bt"><button class="bt forte" data-acao="pago-ok">Certo</button><button class="bt" data-acao="pago-corrigir" data-k="${e(x.k)}">Corrigir</button><button class="texto" data-acao="pago-desfazer" data-k="${e(x.k)}">Desfazer</button></div>`);
  }
  function desfazerPago(k) {
    const b = S.baixas[k], t = b && S.tx.find(y => y.id === b.tx); delete S.baixas[k];
    if (t) { S.tx = S.tx.filter(y => y !== t); loja.apagar([t]).catch(falhou); } salvarGeral(); return contaK(k);
  }
  function formAdiar(x) {
    if (!x) return recado('Esta conta já foi respondida.');
    abrir('Quando você vai pagar?', `<p class="fraca">${e(x.nome)}, ${R(x.valor)}. No dia escolhido, eu pergunto de novo.</p><div class="linha-bt"><button class="bt" data-acao="adiar-dias" data-n="1" data-k="${e(x.k)}">Amanhã</button><button class="bt" data-acao="adiar-dias" data-n="3" data-k="${e(x.k)}">Em 3 dias</button><button class="bt" data-acao="adiar-dias" data-n="7" data-k="${e(x.k)}">Em 1 semana</button></div>
      <form class="form" data-form="adiar" data-id="${e(x.k)}" style="margin-top:1.1rem"><label>Outro dia<input type="date" name="data" min="${N.somaDias(hoje, 1)}" required></label><div class="linha-bt"><button class="bt forte">Salvar</button><button type="button" class="texto" data-acao="nao-vou" data-k="${e(x.k)}">Não vou pagar desta vez</button></div></form>`);
  }
  function adiarPara(k, d) { S.baixas[k] = { q: d }; salvarGeral(); fechar(); desenhar(); recado(`Certo, pergunto de novo em ${diaCurto(d)}.`); proximaPergunta(); }
  let pedido = (() => { const p = new URLSearchParams(location.search), k = p.get('pagar'); return k ? { k, r: p.get('r') } : p.has('semana') ? { semana: true } : null; })();
  function atenderPedido() { // a pessoa tocou na notificação
    const p = pedido; pedido = null; if (!p) return false; history.replaceState(null, '', location.pathname); if (p.semana) { verSemana(); return true; }
    const x = contaK(p.k); if (!x) { recado('Esta conta já foi respondida.'); return false; }
    if (p.r === 'sim') responderSim(p.k); else if (p.r === 'nao') formAdiar(x); else formPergunta(x); return true;
  }
  if ('serviceWorker' in navigator && navigator.serviceWorker.addEventListener) navigator.serviceWorker.addEventListener('message', ev => { if (ev.data && (ev.data.pagar || ev.data.semana) && S) { pedido = ev.data.semana ? { semana: true } : { k: ev.data.pagar, r: ev.data.r }; atenderPedido(); } });
  function perguntarContas() { // uma vez por dia, ao abrir
    if (!S || !loja || loja.tipo === 'exemplo' || $('#janela').open) return false;
    if (atenderPedido()) return true;
    const CP = 'financas-perguntei', l = N.perguntas(S, hoje); if (!l.length) return false;
    try { if (localStorage.getItem(CP) === hoje) return false; localStorage.setItem(CP, hoje); } catch (x) { /* ok */ }
    fila = l.map(x => x.k); proximaPergunta(); return true;
  }

  // ---------- Avisos de limite ----------
  const temPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const CV = 'financas-alertas';
  // Ao abrir: uma janela com o que chegou perto ou passou. Cada aviso aparece uma vez por nível, por mês, neste aparelho.
  function mostrarAlertas() {
    if (!S || !loja || loja.tipo === 'exemplo' || $('#janela').open) return;
    let vistos = {}; try { vistos = JSON.parse(localStorage.getItem(CV)) || {}; } catch (x) { /* ok */ }
    const a = N.alertasNovos(S, hoje.slice(0, 7), vistos); if (!a.novos.length) return;
    try { localStorage.setItem(CV, JSON.stringify(a.vistos)); } catch (x) { /* ok */ }
    const passou = a.novos.some(x => x.nivel === 100);
    abrir(passou ? 'Limite atingido' : 'Limite perto do fim', `<ul class="alertas">${a.novos.map(x => `<li style="--cor:${corNivel(x)}"><div><b>${e(x.nome)}</b><b class="${x.nivel === 100 ? 'ruim' : 'aviso'}">${Math.round(x.uso * 100)}%</b></div><span class="t"><i style="--larg:${Math.min(100, x.uso * 100)}%"></i></span><p>${R(x.gasto)} de ${R(x.limite)}. ${falta(x)}${x.nivel === 80 ? ` até o fim do mês` : ''}.</p></li>`).join('')}</ul><div class="linha-bt"><button class="bt forte" data-acao="fechar">Entendi</button><button class="bt" data-acao="alerta-gastos">Ver gastos</button></div>${loja.tipo === 'nuvem' && temPush() && Notification.permission === 'default' ? '<p class="fraca pequena">Quer saber sem abrir o app? <button class="texto" data-acao="push-ligar">Ativar avisos neste aparelho</button></p>' : ''}`);
  }
  // Convite para ligar os avisos: ao salvar um teto ou limite e, para quem já tem limite, uma vez ao abrir. O pedido do celular só vem depois do toque.
  const CA = 'financas-avisos-depois', CX = 'financas-avisos-convite', TRINTA = 30 * 864e5;
  const esperando = (k) => { try { return Date.now() < +localStorage.getItem(k); } catch (x) { return false; } };
  const adiar = (k) => { try { localStorage.setItem(k, Date.now() + TRINTA); } catch (x) { /* ok */ } };
  async function convidarAvisos(salvou) {
    const livre = () => S && loja && loja.tipo === 'nuvem' && !$('#janela').open;
    const temConta = N.agenda(S || { tx: [], contas: [] }, hoje).some(x => x.perguntar);
    if (!livre() || !(+S.config.teto > 0 || Object.keys(S.limites).length || temConta) || esperando(CA) || (!salvou && esperando(CX))) return;
    const instalar = !temPush() && ehIOS && !instalado();
    if (!instalar && (!temPush() || Notification.permission === 'denied')) return;
    if (!instalar) { await conferirPush(); if (pushAtivo || !livre()) return; }
    adiar(CX);
    abrir('Quer que o Finora avise você?', `<p>${temConta ? 'No dia de cada conta, você recebe uma notificação perguntando se já pagou. ' : ''}${!temConta || +S.config.teto > 0 || Object.keys(S.limites).length ? 'Você é avisado quando o gasto chegar a 80% de um limite e quando atingir o total. ' : ''}A verificação é feita uma vez por dia, de manhã.</p>${instalar ? `<p><b>No iPhone, instale o Finora primeiro.</b> Depois, abra pelo ícone novo: a opção de ativar aparece lá.</p>${passosIOS()}` : '<p class="fraca pequena">A notificação mostra o nome da conta ou do limite, sem o valor. Dá para desligar em Ajustes.</p>'}<div class="linha-bt">${instalar ? '<button class="bt forte" data-acao="fechar">Entendi</button>' : '<button class="bt forte" data-acao="push-ligar">Ativar avisos</button>'}<button class="bt" data-acao="avisos-depois">Agora não</button></div>`);
  }
  const aoAbrir = () => { if (perguntarContas()) return; mostrarAlertas(); convidarAvisos(false).catch(x => console.warn(x.message)); };
  const aparelho = () => { let i = localStorage.getItem('financas-aparelho'); if (!i) { i = 'a' + Math.random().toString(36).slice(2, 12); localStorage.setItem('financas-aparelho', i); } return i; };
  const ponteAvisos = (c) => ponte(c, '/api/avisos');
  const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let pushAtivo = false; // este aparelho está inscrito
  async function conferirPush() { if (!temPush() || !loja || loja.tipo !== 'nuvem') return; const w = await navigator.serviceWorker.getRegistration(); const era = pushAtivo; pushAtivo = !!(w && Notification.permission === 'granted' && await w.pushManager.getSubscription() && localStorage.getItem('financas-push') === usuario.uid); if (era !== pushAtivo && S && ui.tela === 'ajustes' && !$('#janela').open) desenhar(); }
  function blocoAvisos() {
    let h;
    if (loja.tipo !== 'nuvem') h = '<p class="fraca">Disponível quando você entra com a sua conta.</p>';
    else if (!temPush()) h = ehIOS && !instalado() ? `<p>No iPhone, os avisos só funcionam com o Finora instalado. Instale, abra pelo ícone e volte aqui.</p><div><button class="bt" data-acao="instalar">Ver como instalar</button></div>` : '<p class="fraca">Este navegador não aceita avisos.</p>';
    else if (Notification.permission === 'denied') h = '<p>Os avisos estão bloqueados para o Finora. Libere em Configurações do aparelho, Notificações, e volte aqui.</p>';
    else h = pushAtivo ? '<p class="bom"><b>Ligados neste aparelho.</b></p><div class="linha-bt"><button class="bt" data-acao="push-testar">Enviar teste</button><button class="bt perigo" data-acao="push-desligar">Desligar</button></div>' : '<div><button class="bt forte" data-acao="push-ligar">Ativar avisos neste aparelho</button></div>';
    return `<section class="folha ajuste"><header><h2>Avisos no celular</h2><p class="fraca">Uma notificação quando um limite chegar a 80%, quando for atingido, no dia de pagar uma conta e um resumo aos domingos. A verificação é diária, perto das 9h.</p></header><div class="corpo">${h}<label class="marca-ok"><input type="checkbox" id="ck-semana" ${S.config.semResumo ? '' : 'checked'}><span>Receber o resumo da semana aos domingos</span></label></div></section>`;
  }
  const semVolta = (x) => { console.error(x); recado(x.message || 'Não consegui concluir.'); };
  Object.assign(ACOES, {
    'avisos-depois'() { adiar(CA); fechar(); },
    'alerta-gastos'() { fechar(); ui.tela = 'gastos'; ui.cat = ''; ui.pessoa = ''; desenhar(); scrollTo(0, 0); },
    async 'push-ligar'(b) {
      b.disabled = true;
      try {
        if (await Notification.requestPermission() !== 'granted') { fechar(); recado('Sem a permissão, os avisos ficam desligados.'); return desenhar(); } // primeiro a permissão: o iPhone exige que venha direto do toque
        const c = await ponteAvisos({ acao: 'chave' }), w = await navigator.serviceWorker.ready, velha = await w.pushManager.getSubscription();
        if (velha) await velha.unsubscribe();
        const sub = (await w.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(c.chave) })).toJSON();
        await loja.ligarPush(aparelho(), sub); localStorage.setItem('financas-push', usuario.uid); pushAtivo = true; fechar(); desenhar();
        await ponteAvisos({ acao: 'testar', sub });
        recado(c.diario ? 'Avisos ligados. Enviei um de teste.' : 'Enviei um teste, mas a verificação diária ainda não foi configurada no servidor.');
      } catch (x) { semVolta(x); } finally { b.disabled = false; }
    },
    async 'push-testar'(b) { b.disabled = true; try { const w = await navigator.serviceWorker.ready, x = await w.pushManager.getSubscription(); if (!x) throw new Error('Os avisos foram desligados neste aparelho. Ative de novo.'); await ponteAvisos({ acao: 'testar', sub: x.toJSON() }); recado('Teste enviado.'); } catch (x) { semVolta(x); } b.disabled = false; },
    async 'push-desligar'() { try { await desligarAparelho(); recado('Avisos desligados neste aparelho.'); } catch (x) { semVolta(x); } desenhar(); }
  });
  async function desligarAparelho() { if (!pushAtivo) return; pushAtivo = false; localStorage.removeItem('financas-push'); await loja.desligarPush(aparelho()); const w = await navigator.serviceWorker.ready, x = await w.pushManager.getSubscription(); if (x) await x.unsubscribe(); }

  // ---------- Começo ----------
  let contasVistas = false;
  function receber(novo, doServidor) {
    if (antesExemplo) { antesExemplo.S = novo; return; }
    const primeira = !S; S = novo;
    if (!$('#janela').open && document.activeElement.id !== 'busca' && !(document.activeElement.form && $('#tela').contains(document.activeElement))) desenhar();
    if (primeira) conferirPush().catch(x => console.warn(x.message));
    if (primeira && new URLSearchParams(location.search).has('novo')) formNovo();
    if (doServidor && !sincAuto && loja.tipo === 'nuvem') { sincAuto = true; if (S.conexoes.some(c => !c.ultima || Date.now() - Date.parse(c.ultima) > 6 * 36e5)) setTimeout(() => sincronizar(true)); else setTimeout(aoAbrir); }
    else if (primeira && loja.tipo === 'local') setTimeout(perguntarContas);
    if (doServidor && loja.tipo !== 'exemplo' && !contasVistas) { contasVistas = true; if (N.acharContas(S, hoje)) { salvarGeral(); if (!$('#janela').open) desenhar(); } }
    if (doServidor && loja.tipo !== 'exemplo' && S.config.regras !== 4) { // as regras de Mercado e Compras mudaram: corrige o que já estava salvo, menos o que foi escolhido à mão
      S.config.regras = 4; N.limparBaixas(S, hoje); const m = [...new Set(N.juntarCompras(S).concat(reclassificar()))]; salvarTx(m); salvarGeral(); if (!$('#janela').open) desenhar();
    }
  }
  // ---------- Login ----------
  function telaCheia(html) {
    S = null; document.body.classList.add('sem-menu'); $('#menu').hidden = true; $('#mais').hidden = true; $('#avisos').innerHTML = ''; fechar();
    $('#tela').innerHTML = html;
  }
  const VITRINE = `<div class="entrada"><div class="vitrine">${MARCA}<p class="frase">Veja para onde seu dinheiro vai e por que não sobra</p><ul class="queda" aria-hidden="true">${[['Seu salário', 0, 100, '#f3f8f5'], ['Contas fixas', 0, 38, '#76a5e0'], ['Parcelas', 38, 24, '#cd8ac5'], ['Dia a dia', 62, 26, '#4fbccd'], ['Sobra', 88, 12, '#f0bc4e']].map(([n, d, l, c], i) => `<li style="--de:${d}%;--larg:${l}%;--cor:${c};--t:${i * 110}ms"><span>${n}</span><i></i></li>`).join('')}</ul></div>`;
  const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true" style="stroke:none"><path fill="#EA4335" d="M24 9.5c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.500c0-1.600-.2-3.100-.4-4.500H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.500z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
  function telaEntrar(modo, email) {
    modo = modo || 'entrar';
    const T = { entrar: ['Entre na sua conta', 'Entrar'], criar: ['Crie sua conta', 'Criar conta'], esqueci: ['Crie uma senha nova', 'Enviar link'] }[modo];
    telaCheia(`${VITRINE}<div class="login"><h1>${T[0]}</h1>
      ${modo === 'esqueci' ? '<p>Informe o e-mail da sua conta. Você recebe um link para escolher outra senha.</p>' : `<button class="bt google" data-acao="google">${GOOGLE}Continuar com Google</button><p class="ou fraca">ou com e-mail e senha</p>`}
      <form class="form" data-form="${modo}"><label>E-mail<input type="email" name="email" id="login-email" required autocomplete="email" value="${e(email || '')}"></label>
      ${modo === 'esqueci' ? '' : `<label>Senha<input type="password" name="senha" required ${modo === 'criar' ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'}></label>${modo === 'criar' ? '<p class="fraca pequena" style="margin-top:-.6rem">Use pelo menos 8 caracteres.</p>' : ''}<label class="marca-ok"><input type="checkbox" id="ver-senha"><span>Mostrar senha</span></label>`}
      <button class="bt forte">${T[1]}</button></form>
      <div class="trocas">${modo === 'entrar' ? '<button class="texto" data-acao="login" data-modo="criar">Criar conta</button><button class="texto" data-acao="login" data-modo="esqueci">Esqueci a senha</button>' : '<button class="texto" data-acao="login" data-modo="entrar">Já tenho conta</button>'}</div></div></div>`);
  }
  function telaConfirmar(u) {
    telaCheia(`${VITRINE}<div class="login"><h1>Confirme seu e-mail</h1><p>Enviamos um link para <b style="overflow-wrap:anywhere">${e(u.email)}</b>. Abra o link e volte aqui. Se não encontrar, veja no spam.</p>
      <button class="bt forte" data-acao="ja-confirmei">Já confirmei</button><div class="trocas"><button class="texto" data-acao="reenviar">Enviar de novo</button><button class="texto" data-acao="sair">Usar outro e-mail</button></div></div></div>`);
  }
  const ERROS_LOGIN = {
    'auth/invalid-credential': 'E-mail ou senha incorretos. Se você criou a conta com o Google, use o botão do Google.', 'auth/wrong-password': 'E-mail ou senha incorretos.', 'auth/user-not-found': 'E-mail ou senha incorretos.', 'auth/invalid-login-credentials': 'E-mail ou senha incorretos.',
    'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Entre com a senha ou com o Google.', 'auth/weak-password': 'Esta senha é fraca. Use pelo menos 8 caracteres.', 'auth/password-does-not-meet-requirements': 'A senha não atende às regras definidas no Firebase.', 'auth/invalid-email': 'Este e-mail não é válido.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.', 'auth/network-request-failed': 'Sem conexão com a internet.', 'auth/user-disabled': 'Esta conta foi desativada.',
    'auth/operation-not-allowed': 'Este tipo de login está desligado. Ative em Firebase, Authentication, Método de login.', 'auth/configuration-not-found': 'O login ainda não foi ativado. No Firebase, abra Authentication e clique em Começar.',
    'auth/unauthorized-domain': 'Autorize este endereço em Firebase, Authentication, Configurações, Domínios autorizados.', 'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.',
    'auth/operation-not-supported-in-this-environment': 'O login não funciona abrindo o arquivo direto. Use o endereço da Vercel.'
  };
  const erroLogin = (x) => ERROS_LOGIN[x.code] || 'Não consegui concluir: ' + x.message;
  Object.assign(ENVIOS, {
    async entrar(f) { try { await firebase.auth().signInWithEmailAndPassword(f.get('email').trim(), f.get('senha')); return false; } catch (x) { return erroLogin(x); } },
    async criar(f) {
      let c; try { c = await firebase.auth().createUserWithEmailAndPassword(f.get('email').trim(), f.get('senha')); } catch (x) { return erroLogin(x); }
      try { await c.user.sendEmailVerification(); } catch (x) { recado('A conta foi criada, mas o e-mail não saiu. Toque em “Enviar de novo”.'); }
      return false;
    },
    async esqueci(f) {
      const m = f.get('email').trim();
      try { await firebase.auth().sendPasswordResetEmail(m); } catch (x) { if (x.code !== 'auth/user-not-found') return erroLogin(x); }
      telaEntrar('entrar', m); recado('Se existir uma conta com este e-mail, o link chega em alguns minutos.'); return false;
    }
  });
  Object.assign(ACOES, {
    login(b) { telaEntrar(b.dataset.modo, ($('#login-email') || {}).value); },
    google() { firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(x => { if (!/popup-closed|cancelled-popup/.test(x.code)) recado(erroLogin(x)); }); },
    async 'ja-confirmei'(b) {
      b.disabled = true;
      try { const u = firebase.auth().currentUser; await u.reload(); if (u.emailVerified) { await u.getIdToken(true); return abrirConta(u); } recado('O e-mail ainda não foi confirmado. Abra o link que enviamos.'); } catch (x) { recado(erroLogin(x)); }
      b.disabled = false;
    },
    async reenviar(b) { b.disabled = true; try { await firebase.auth().currentUser.sendEmailVerification(); recado('Link enviado de novo.'); } catch (x) { recado(erroLogin(x)); } b.disabled = false; }
  });

  const carregar = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Não carregou ' + src)); document.head.append(s); });
  async function comecar() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(x => console.warn(x));
    const cfg = window.FIREBASE_CONFIG || {};
    if (!cfg.apiKey || !cfg.projectId) { loja = D.local(); loja.iniciar(receber); return; }
    for (const m of ['app', 'auth', 'firestore']) await carregar(`vendor/firebase-${m}-compat.js`);
    firebase.initializeApp(cfg);
    const db = firebase.firestore(); await db.enablePersistence({ synchronizeTabs: true }).catch(x => console.warn('Sem modo offline:', x.code));
    nuvemDb = db; firebase.auth().languageCode = 'pt-BR';
    firebase.auth().onAuthStateChanged(abrirConta);
  }
  let nuvemDb = null;
  function abrirConta(u) {
    if (loja) loja.parar(); loja = null; usuario = u; sincAuto = false; antesExemplo = null; S = null; ui.sinc = false; ui.tela = 'inicio'; ui.mes = hojeStr().slice(0, 7);
    if (!u) return telaEntrar();
    if (!u.emailVerified) return telaConfirmar(u);
    telaCheia('<p class="fraca" style="padding:2rem">Carregando seus dados…</p>');
    loja = D.nuvem(nuvemDb, u.uid, x => { if (!usuario) return; console.error(x); telaCheia(`<div class="vinda"><h1>Não consegui abrir seus dados</h1><p>${x.code === 'permission-denied' ? 'O Firestore recusou o acesso. Publique as regras do arquivo firestore.rules, como no guia.' : e(x.message)}</p><div><button class="bt" data-acao="sair">Sair da conta</button></div></div>`); });
    loja.iniciar(receber);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S && hojeStr() !== hoje) { hoje = hojeStr(); sincAuto = false; desenhar(); sincronizar(true); } });
  comecar().catch(x => { console.error(x); $('#tela').innerHTML = `<div class="vinda"><h1>O app não abriu</h1><p>${e(x.message)}</p></div>`; });
})();
