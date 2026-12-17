/* Telas do Gestão Multiclientes */
(function () {
  'use strict';
  const CFG = window.APP_CONFIG;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NF = new Intl.NumberFormat('pt-BR');
  const n = v => NF.format(Math.round(v || 0));
  const dec = (v, d) => v == null || isNaN(v) ? '—' : new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d == null ? 1 : d, maximumFractionDigits: d == null ? 1 : d }).format(v);
  const pct = (a, b) => b ? dec(100 * a / b, 1) + '%' : '—';
  const hm = m => { if (m == null || isNaN(m)) return '—'; const s = m < 0 ? '-' : '+'; m = Math.abs(Math.round(m)); return s + String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const mesLbl = m => m.startsWith('ano-') ? 'Acumulado ' + m.slice(4) : MESES[+m.slice(5, 7) - 1] + '/' + m.slice(0, 4);
  const mesCurto = m => MESES[+m.slice(5, 7) - 1];
  const cliLbl = c => c === 'nao_identificado' ? 'Não identificado' : (CFG.clientes[c] || c);
  const mediana = a => { if (!a || !a.length) return null; const s = a.slice().sort((x, y) => x - y); const i = Math.floor(s.length / 2); return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const ate = (a, lim) => a && a.length ? a.filter(x => x <= lim).length / a.length : null;
  const soma = o => Object.values(o || {}).reduce((a, b) => a + (+b || 0), 0);

  // Cores: a cor acompanha a pessoa/cliente, nunca a posição
  const COR_PESSOA = { gabrielle: '#257de0', maike: '#f47230', larice: '#00b894', jadson: '#f2a600', hannah: '#ee7fac', miguel: '#6a4ce2' };
  const COR_OUTROS = '#a3a9b1', COR_TIME = '#257de0';
  const COR_CLI = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const corCli = c => COR_CLI[Object.keys(CFG.clientes).indexOf(c)] || COR_OUTROS;
  const ST = { ok: '#0aac23', rp: '#dc3c3d', ag: '#fbb315' };

  const S = { aba: 'cliente', sub: {}, mes: null, f: { cli: 'all', tipo: 'all', base: 'docCond', pessoa: 'all', visao: 'dia', satisf: 'all' }, cache: {} };

  // ---------- gráficos ----------
  const charts = [];
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.locale = 'pt-BR'; Chart.defaults.font.size = 12; Chart.defaults.color = '#5b6472';
  Chart.defaults.plugins.legend.labels.boxWidth = 10; Chart.defaults.plugins.legend.labels.boxHeight = 10;
  Chart.defaults.plugins.tooltip.backgroundColor = '#1d2733'; Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.callbacks.label = c => ' ' + (c.dataset.label ? c.dataset.label + ': ' : '') + NF.format(c.parsed.y != null && c.chart.options.indexAxis !== 'y' ? c.parsed.y : c.parsed.x);
  function grafico(id, cfg) {
    const el = $(id); if (!el) return;
    const base = { responsive: true, maintainAspectRatio: false, interaction: { mode: 'nearest', intersect: false },
      scales: {}, plugins: { legend: { display: (cfg.data.datasets || []).length > 1, position: 'top', align: 'start' } } };
    const op = Object.assign(base, cfg.options || {});
    if (cfg.type === 'bar' || cfg.type === 'line') {
      const ix = op.indexAxis === 'y';
      op.scales = Object.assign({
        x: { grid: { display: ix, color: '#eef0f3' }, stacked: !!cfg.stacked, ticks: { autoSkip: !ix } , beginAtZero: true },
        y: { grid: { display: !ix, color: '#eef0f3' }, stacked: !!cfg.stacked, beginAtZero: true, ticks: ix ? { autoSkip: false } : { precision: 0 } }
      }, op.scales || {});
    }
    cfg.data.datasets.forEach(d => {
      if (cfg.type === 'bar') Object.assign(d, { borderRadius: cfg.stacked ? 0 : 4, borderSkipped: 'start', maxBarThickness: 34, borderColor: '#fff', borderWidth: cfg.stacked ? { top: 0, right: 0, bottom: 0, left: 0 } : 0 });
      if (cfg.type === 'line') Object.assign(d, { borderWidth: 2, pointRadius: 3, pointHoverRadius: 5, tension: 0, backgroundColor: d.borderColor });
    });
    charts.push(new Chart(el, { type: cfg.type, data: cfg.data, options: op }));
  }
  const limpaGraficos = () => { while (charts.length) charts.pop().destroy(); };

  // ---------- componentes ----------
  const card = (titulo, valor, sub, extra) => `<div class="card"><span class="card-t">${titulo}</span><b class="card-v">${valor}</b>${sub ? `<span class="card-s">${sub}</span>` : ''}${extra || ''}</div>`;
  const painel = (titulo, corpo, cls, nota) => `<section class="painel ${cls || ''}"><header><h3>${titulo}</h3>${nota ? `<span class="nota">${nota}</span>` : ''}</header>${corpo}</section>`;
  const canvas = (id, alt) => `<div class="graf" style="height:${alt || 260}px"><canvas id="${id}"></canvas></div>`;
  const vazio = txt => `<div class="vazio">${txt}</div>`;
  function tabela(cols, linhas, opt) {
    opt = opt || {};
    if (!linhas.length) return vazio(opt.vazio || 'Sem dados no período.');
    return `<div class="tab-wrap"><table class="tab"><thead><tr>${cols.map((c, i) => `<th class="${i && !opt.texto?.includes(i) ? 'num' : ''}">${c}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr class="${l._cls || ''}">${l.map((v, i) => `<td class="${i && !opt.texto?.includes(i) ? 'num' : ''}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  const bolinha = cor => `<i class="bol" style="background:${cor}"></i>`;
  function posicao(arr, meu) {
    if (!arr || !arr.length) return null;
    return { pos: 1 + arr.filter(v => v > (meu || 0)).length, de: arr.length };
  }
  // Ranking anônimo: barras com os números do time; só a própria barra tem nome
  function rankingAnon(arr, meu, rotulo) {
    if (!arr || !arr.length) return vazio('Sem dados no período.');
    const max = Math.max(...arr, 1); let marcou = false;
    return `<ol class="rank">${arr.map((v, i) => {
      const eu = !marcou && v === (meu || 0); if (eu) marcou = true;
      return `<li class="${eu ? 'eu' : ''}"><span class="rk-pos">${i + 1}º</span><span class="rk-nome">${eu ? 'Você' : 'Colega'}</span><span class="rk-barra"><i style="width:${100 * v / max}%"></i></span><span class="rk-v">${n(v)}${rotulo || ''}</span></li>`;
    }).join('')}</ol>`;
  }
  function rankingNomes(itens) { // [{nome, v, cor}]
    const s = itens.slice().sort((a, b) => b.v - a.v); const max = Math.max(...s.map(x => x.v), 1);
    return `<ol class="rank">${s.map((x, i) => `<li><span class="rk-pos">${i + 1}º</span><span class="rk-nome">${bolinha(x.cor)}${esc(x.nome)}</span><span class="rk-barra"><i style="width:${100 * x.v / max}%;background:${x.cor}"></i></span><span class="rk-v">${n(x.v)}</span></li>`).join('')}</ol>`;
  }
  const selecao = (id, rot, ops, val) => `<label class="fil">${rot}<select id="${id}">${ops.map(([v, t]) => `<option value="${esc(v)}" ${v === val ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const botoes = (id, ops, val) => `<div class="seg" id="${id}">${ops.map(([v, t]) => `<button data-v="${v}" class="${v === val ? 'on' : ''}">${t}</button>`).join('')}</div>`;

  // ---------- dados ----------
  const anoSel = () => S.mes.startsWith('ano-') ? S.mes.slice(4) : null;
  const mesesDoAno = ano => (S.idx.meses || []).filter(m => m.startsWith(ano));
  async function cache(k, f) { if (!(k in S.cache)) S.cache[k] = await f(); return S.cache[k]; }
  async function docCliente(mes) {
    if (mes.startsWith('ano-')) { let s = null; for (const m of mesesDoAno(mes.slice(4))) s = Dados.somar(s, await docCliente(m)); return s || {}; }
    return cache('c:' + mes, async () => (await Store.get('cliente', mes)) || {});
  }
  async function docPessoa(ch, mes) {
    if (mes.startsWith('ano-')) { let s = null; for (const m of mesesDoAno(mes.slice(4))) s = Dados.somar(s, await docPessoa(ch, m)); return s || {}; }
    return cache('p:' + ch + ':' + mes, async () => (await Store.get('time', ch + '__' + mes)) || {});
  }
  const docRanking = mes => cache('r:' + mes, async () => ((await Store.get('ranking', mes)) || {}).r || {});
  const docBH = ch => cache('bh:' + ch, async () => (await Store.get('bh', ch)) || null);
  async function serie(f) { const out = []; for (const m of S.idx.meses || []) out.push([m, f(await docCliente(m))]); return out; }
  async function seriePessoa(ch, f) { const out = []; for (const m of S.idx.meses || []) out.push([m, f(await docPessoa(ch, m))]); return out; }
  const pessoasVisiveis = () => S.admin ? S.eq.pessoas : S.eq.pessoas.filter(p => p.chave === S.chave);
  const nomePessoa = ch => ((S.eq.pessoas.concat(S.eq.bh || [])).find(p => p.chave === ch) || {}).nome || ch;

  // filtros de cliente/tipo aplicados a mapas {cliente: {tipo: x}}
  function filtraCT(m, cli, tipo) {
    const out = [];
    Object.entries(m || {}).forEach(([c, ts]) => { if (cli !== 'all' && c !== cli) return; Object.entries(ts || {}).forEach(([t, v]) => { if (tipo !== 'all' && t !== tipo) return; out.push([c, t, v]); }); });
    return out;
  }
  const somaVet = (linhas, k) => { const s = new Array(k).fill(0); linhas.forEach(([, , v]) => (Array.isArray(v) ? v : [v]).forEach((x, i) => s[i] += x || 0)); return s; };

  // ---------- navegação ----------
  const SUBS = {
    cliente: [['geral', 'Visão geral'], ['documentos', 'Documentos'], ['inspecoes', 'Inspeções'], ['auditoria', 'Auditoria presencial'], ['ocorrencias', 'Ocorrências'], ['atendimento', 'Atendimento'], ['cadastros', 'Cadastros']],
    time: [['resumo', 'Meu mês'], ['documentos', 'Documentos'], ['atendimento', 'Atendimento'], ['emails', 'E-mails'], ['bh', 'Banco de horas']],
    admin: [['bases', 'Atualizar bases'], ['meses', 'Meses'], ['manuais', 'E-mails e banco de horas'], ['usuarios', 'Usuários']]
  };
  function montarNav() {
    document.querySelectorAll('#abas button').forEach(b => { b.hidden = b.dataset.admin != null && !S.admin; b.classList.toggle('on', b.dataset.aba === S.aba); });
    const subs = SUBS[S.aba].map(([k, t]) => [k, k === 'resumo' && S.admin ? 'Resumo do time' : t]);
    if (!S.sub[S.aba]) S.sub[S.aba] = subs[0][0];
    $('subabas').innerHTML = subs.map(([k, t]) => `<button data-sub="${k}" class="${S.sub[S.aba] === k ? 'on' : ''}">${t}</button>`).join('');
    const meses = (S.idx.meses || []).slice().sort().reverse();
    const anos = [...new Set(meses.map(m => m.slice(0, 4)))];
    const ops = anos.map(a => ['ano-' + a, 'Acumulado ' + a]).concat(meses.map(m => [m, mesLbl(m)]));
    if (!S.mes || !ops.some(o => o[0] === S.mes)) S.mes = meses[0] || 'ano-' + new Date().getFullYear();
    $('selMes').innerHTML = ops.map(([v, t]) => `<option value="${v}" ${v === S.mes ? 'selected' : ''}>${t}</option>`).join('');
    $('selMes').parentElement.hidden = S.aba === 'admin';
  }
  async function render() {
    montarNav(); limpaGraficos();
    const tela = S.aba + '.' + S.sub[S.aba];
    $('conteudo').innerHTML = '<div class="carregando">Carregando…</div>'; $('filtros').innerHTML = '';
    try { await (TELAS[tela] || (() => { $('conteudo').innerHTML = vazio('Tela não encontrada.'); }))(); }
    catch (e) { console.error(e); $('conteudo').innerHTML = vazio('Não foi possível carregar: ' + esc(e.message || e)); }
  }
  // filtros comuns; cada tela declara os que usa
  function filtros(lista, extra) {
    const ops = { cli: () => selecao('fCli', 'Cliente', [['all', 'Todos']].concat(Object.entries(CFG.clientes)), S.f.cli) };
    $('filtros').innerHTML = (extra || '') + lista.map(k => ops[k] ? ops[k]() : k).join('');
    const liga = (id, campo, reset) => { const el = $(id); if (el) el.onchange = () => { S.f[campo] = el.value; if (reset) S.f.tipo = 'all'; render(); }; };
    liga('fCli', 'cli'); liga('fTipo', 'tipo'); liga('fPessoa', 'pessoa'); liga('fSatisf', 'satisf');
    document.querySelectorAll('#filtros .seg').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (!b) return; const campo = g.id.slice(1).toLowerCase(); if (campo === 'base') S.f.tipo = 'all'; S.f[campo] = b.dataset.v; render(); });
  }
  const filtroTipo = tipos => selecao('fTipo', 'Tipo', [['all', 'Todos']].concat(Object.entries(tipos || {}).sort((a, b) => a[1].localeCompare(b[1]))), S.f.tipo);
  const filtroPessoa = () => S.admin ? selecao('fPessoa', 'Pessoa', [['all', 'Todo o time']].concat(S.eq.pessoas.map(p => [p.chave, p.nome])), S.f.pessoa) : '';
  const BASES_DOC = [['docCond', 'Condutor'], ['docVeic', 'Veículo'], ['docTransp', 'Transportador']];

  // =====================================================================
  // GESTÃO CLIENTE
  // =====================================================================
  const TELAS = {};

  TELAS['cliente.geral'] = async () => {
    filtros([]);
    const c = await docCliente(S.mes);
    const linhas = Object.keys(CFG.clientes).map(cli => {
      const dv = ['docCond', 'docVeic'].map(m => somaVet(filtraCT((c[m] || {}).val, cli, 'all'), 4)).reduce((a, b) => a.map((x, i) => x + b[i]));
      const cad = ['docCond', 'docVeic'].map(m => somaVet(filtraCT((c[m] || {}).cad, cli, 'all'), 2)).reduce((a, b) => a.map((x, i) => x + b[i]));
      const insp = soma(((c.insp || {}).feitas || {})[cli]);
      const oc = (((c.ocorr || {}).total || {})[cli] || [0, 0]);
      const aud = cli === 'amazonfrota' && c.aud ? soma(Object.values(c.aud.dias || {}).map(v => v[0] + v[1] + v[2])) : null;
      return { cli, dv, cad, insp, oc, aud };
    });
    const tot = linhas.reduce((a, l) => ({ dvT: a.dvT + l.dv[0] + l.dv[1], dvO: a.dvO + l.dv[2] + l.dv[3], cad: a.cad + l.cad[0], sv: a.sv + l.cad[1], insp: a.insp + l.insp, oc: a.oc + l.oc[0] }), { dvT: 0, dvO: 0, cad: 0, sv: 0, insp: 0, oc: 0 });
    const oc = c.octa || {};
    $('conteudo').innerHTML = `
      <div class="cards">
        ${card('Documentos validados', n(tot.dvT + tot.dvO), `Time ${pct(tot.dvT, tot.dvT + tot.dvO)} · outras pessoas ${n(tot.dvO)}`)}
        ${card('Documentos cadastrados', n(tot.cad), 'condutor + veículo')}
        ${card('Sem validação contratada', n(tot.sv), pct(tot.sv, tot.cad) + ' dos cadastrados')}
        ${card('Inspeções realizadas', n(tot.insp))}
        ${card('Ocorrências', n(tot.oc), 'pela data da ocorrência')}
        ${card('Chats atendidos', oc.total ? n(oc.realizadas) : '—', oc.total ? `${n(oc.perdidas || 0)} perdidos` : 'sem base no período')}
      </div>
      ${painel('Por cliente', tabela(['Cliente', 'Validados pelo time', 'Validados por outras pessoas', 'Cadastrados', 'Sem validação', 'Inspeções', 'Ocorrências', 'Auditorias presenciais'],
        linhas.map(l => [bolinha(corCli(l.cli)) + esc(cliLbl(l.cli)), n(l.dv[0] + l.dv[1]), n(l.dv[2] + l.dv[3]), n(l.cad[0]), n(l.cad[1]), n(l.insp), n(l.oc[0]), l.aud == null ? '—' : n(l.aud)])), '', 'Documentos = condutor + veículo')}
      ${painel('Documentos validados por mês', canvas('gGeral', 240), '', 'Time × outras pessoas')}`;
    const s = await serie(d => ['docCond', 'docVeic'].map(m => somaVet(filtraCT((d[m] || {}).val, 'all', 'all'), 4)).reduce((a, b) => a.map((x, i) => x + b[i])));
    grafico('gGeral', { type: 'bar', stacked: true, data: { labels: s.map(x => mesCurto(x[0])), datasets: [
      { label: 'Time', data: s.map(x => x[1][0] + x[1][1]), backgroundColor: COR_TIME },
      { label: 'Outras pessoas', data: s.map(x => x[1][2] + x[1][3]), backgroundColor: COR_OUTROS }] } });
  };

  TELAS['cliente.documentos'] = async () => {
    const c = await docCliente(S.mes); const mod = S.f.base; const d = c[mod] || {};
    filtros(['cli', filtroTipo(d.tipos)], botoes('fBase', BASES_DOC, mod));
    const cli = S.f.cli, tipo = S.f.tipo, T = d.tipos || {};
    if (mod === 'docTransp') {
      const ls = filtraCT(d.cad, cli, tipo); const s = somaVet(ls, 2);
      const porTipo = {}; ls.forEach(([, t, v]) => { porTipo[t] = porTipo[t] || [0, 0]; porTipo[t][0] += v[0]; porTipo[t][1] += v[1]; });
      const porCli = {}; ls.forEach(([cc, , v]) => { porCli[cc] = porCli[cc] || [0, 0]; porCli[cc][0] += v[0]; porCli[cc][1] += v[1]; });
      const tops = Object.entries(porTipo).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1]));
      $('conteudo').innerHTML = `<div class="cards">${card('Documentos cadastrados', n(s[0] + s[1]))}${card('Pelo time', n(s[0]), pct(s[0], s[0] + s[1]))}${card('Por outras pessoas', n(s[1]))}</div>
        <div class="grade2">${painel('Ranking de tipos de documento', canvas('gTipos', Math.max(200, tops.length * 30)))}
        ${painel('Por cliente', tabela(['Cliente', 'Pelo time', 'Por outras pessoas', 'Total'], Object.entries(porCli).map(([cc, v]) => [esc(cliLbl(cc)), n(v[0]), n(v[1]), n(v[0] + v[1])])))}</div>
        <p class="rodape-nota">Documento de transportador não tem validação: conta o cadastro do documento no sistema.</p>`;
      grafico('gTipos', { type: 'bar', stacked: true, options: { indexAxis: 'y' }, data: { labels: tops.map(x => T[x[0]] || x[0]), datasets: [{ label: 'Time', data: tops.map(x => x[1][0]), backgroundColor: COR_TIME }, { label: 'Outras pessoas', data: tops.map(x => x[1][1]), backgroundColor: COR_OUTROS }] } });
      return;
    }
    const lv = filtraCT(d.val, cli, tipo), v = somaVet(lv, 4);
    const lc = filtraCT(d.cad, cli, tipo), cd = somaVet(lc, 2);
    const slaT = [], slaO = []; Object.entries(d.sla || {}).forEach(([cc, x]) => { if (cli !== 'all' && cc !== cli) return; slaT.push(...(x.time || [])); slaO.push(...(x.outros || [])); });
    const sla = tipo === 'all' ? slaT.concat(slaO) : null;
    const tot = v[0] + v[1] + v[2] + v[3];
    const porTipo = {}; lv.forEach(([, t, x]) => { porTipo[t] = porTipo[t] || [0, 0, 0, 0]; x.forEach((y, i) => porTipo[t][i] += y); });
    const tops = Object.entries(porTipo).sort((a, b) => soma(b[1]) - soma(a[1])).slice(0, 15);
    const porCli = Object.keys(CFG.clientes).map(cc => {
      if (cli !== 'all' && cc !== cli) return null;
      const a = somaVet(filtraCT(d.val, cc, tipo), 4), b = somaVet(filtraCT(d.cad, cc, tipo), 2); const sl = (d.sla || {})[cc] || {};
      if (!soma(a) && !soma(b)) return null;
      return [bolinha(corCli(cc)) + esc(cliLbl(cc)), n(a[0] + a[1]), n(a[2] + a[3]), pct(a[1] + a[3], soma(a)), tipo === 'all' ? dec(mediana((sl.time || []).concat(sl.outros || []))) : '—', n(b[0]), n(b[1])];
    }).filter(Boolean);
    const opor = lc.filter(([, , x]) => x[1] > 0).sort((a, b) => b[2][1] - a[2][1]).map(([cc, t, x]) => [esc(cliLbl(cc)), esc(T[t] || t), n(x[1]), pct(x[1], x[0])]);
    $('conteudo').innerHTML = `
      <div class="cards">
        ${card('Validados', n(tot), `${n(v[0] + v[2])} aprovados · ${n(v[1] + v[3])} reprovados`)}
        ${card('Pelo time', n(v[0] + v[1]), pct(v[0] + v[1], tot) + ' do total')}
        ${card('Por outras pessoas', n(v[2] + v[3]), pct(v[2] + v[3], tot) + ' do total')}
        ${card('Taxa de reprovação', pct(v[1] + v[3], tot))}
        ${card('SLA de validação', sla && sla.length ? dec(mediana(sla)) + ' h' : '—', sla && sla.length ? `mediana em horas úteis · ${pct(ate(sla, 9) * sla.length, sla.length)} em até 8 h` : 'disponível sem filtro de tipo')}
        ${card('Cadastrados no período', n(cd[0]), `${n(cd[1])} sem validação contratada (${pct(cd[1], cd[0])})`)}
      </div>
      <div class="grade2">
        ${painel('Ranking de tipos de documento validados', canvas('gTipos', Math.max(220, tops.length * 28)))}
        ${painel('Validados por mês', canvas('gEvo', 280), '', 'Time × outras pessoas')}
      </div>
      ${painel('Por cliente', tabela(['Cliente', 'Validados pelo time', 'Por outras pessoas', 'Reprovação', 'SLA mediano (h úteis)', 'Cadastrados', 'Sem validação'], porCli))}
      ${painel('Oportunidades: documentos cadastrados sem validação', tabela(['Cliente', 'Tipo de documento', 'Sem validação', '% dos cadastrados'], opor, { texto: [1], vazio: 'Nenhum documento sem validação no período.' }), '', 'cliente ou tipo de documento sem validação contratada')}`;
    grafico('gTipos', { type: 'bar', stacked: true, options: { indexAxis: 'y' }, data: { labels: tops.map(x => T[x[0]] || x[0]), datasets: [
      { label: 'Time', data: tops.map(x => x[1][0] + x[1][1]), backgroundColor: COR_TIME }, { label: 'Outras pessoas', data: tops.map(x => x[1][2] + x[1][3]), backgroundColor: COR_OUTROS }] } });
    const s = await serie(dd => somaVet(filtraCT((dd[mod] || {}).val, cli, tipo), 4));
    grafico('gEvo', { type: 'bar', stacked: true, data: { labels: s.map(x => mesCurto(x[0])), datasets: [
      { label: 'Time', data: s.map(x => x[1][0] + x[1][1]), backgroundColor: COR_TIME }, { label: 'Outras pessoas', data: s.map(x => x[1][2] + x[1][3]), backgroundColor: COR_OUTROS }] } });
  };

  TELAS['cliente.inspecoes'] = async () => {
    const c = await docCliente(S.mes); const d = c.insp || {}; const T = d.tipos || {};
    filtros(['cli', filtroTipo(T)]);
    const cli = S.f.cli, tipo = S.f.tipo;
    const lf = filtraCT(d.feitas, cli, tipo); const total = lf.reduce((a, x) => a + x[2], 0);
    const lv = filtraCT(d.val, cli, tipo); const v = somaVet(lv, 4); const tv = soma(v);
    const porCli = {}, porTipo = {}; lf.forEach(([cc, t, x]) => { porCli[cc] = (porCli[cc] || 0) + x; porTipo[t] = (porTipo[t] || 0) + x; });
    const tc = Object.entries(porCli).sort((a, b) => b[1] - a[1]); const tt = Object.entries(porTipo).sort((a, b) => b[1] - a[1]).slice(0, 15);
    const mot = []; Object.entries(d.motivos || {}).forEach(([cc, l]) => { if (cli !== 'all' && cc !== cli) return; l.forEach(x => mot.push([esc(cliLbl(cc)), esc(x.k), n(x.n)])); });
    mot.sort((a, b) => +b[2].replace(/\D/g, '') - +a[2].replace(/\D/g, ''));
    $('conteudo').innerHTML = `
      <div class="cards">
        ${card('Inspeções realizadas', n(total))}
        ${card('Validadas (sem Amazon)', n(tv), tv ? `${n(v[1] + v[3])} reprovadas (${pct(v[1] + v[3], tv)})` : 'indicador preparado')}
        ${card('Validadas pelo time', n(v[0] + v[1]))}
        ${card('Validadas por outras pessoas', n(v[2] + v[3]))}
      </div>
      <div class="grade2">
        ${painel('Inspeções por cliente', canvas('gCli', Math.max(200, tc.length * 34)))}
        ${painel('Inspeções por tipo', canvas('gTipo', Math.max(200, tt.length * 28)))}
      </div>
      ${painel('Inspeções realizadas por mês', canvas('gEvo', 260))}
      ${painel('Motivos de reprovação na validação', tabela(['Cliente', 'Motivo', 'Inspeções'], mot.slice(0, 20), { texto: [1], vazio: 'Nenhuma inspeção reprovada na validação no período (a validação de inspeções da Amazon não entra).' }))}`;
    grafico('gCli', { type: 'bar', options: { indexAxis: 'y' }, data: { labels: tc.map(x => cliLbl(x[0])), datasets: [{ label: 'Inspeções', data: tc.map(x => x[1]), backgroundColor: tc.map(x => corCli(x[0])) }] } });
    grafico('gTipo', { type: 'bar', options: { indexAxis: 'y' }, data: { labels: tt.map(x => T[x[0]] || x[0]), datasets: [{ label: 'Inspeções', data: tt.map(x => x[1]), backgroundColor: COR_TIME }] } });
    const clis = cli === 'all' ? Object.keys(CFG.clientes) : [cli];
    const s = await serie(dd => { const o = {}; filtraCT((dd.insp || {}).feitas, cli, tipo).forEach(([cc, , x]) => o[cc] = (o[cc] || 0) + x); return o; });
    grafico('gEvo', { type: 'line', data: { labels: s.map(x => mesCurto(x[0])), datasets: clis.filter(cc => s.some(x => x[1][cc])).map(cc => ({ label: cliLbl(cc), data: s.map(x => x[1][cc] || 0), borderColor: corCli(cc) })) } });
  };

  TELAS['cliente.auditoria'] = async () => {
    const c = await docCliente(S.mes); const d = c.aud || {};
    filtros([], botoes('fVisao', [['dia', 'Por dia'], ['semana', 'Por semana'], ['mes', 'Por mês']], S.f.visao));
    const dias = Object.entries(d.dias || {}).sort();
    const t = dias.reduce((a, [, v]) => a.map((x, i) => x + v[i]), [0, 0, 0]); const tot = soma(t);
    const diasUteis = dias.filter(([k]) => { const w = new Date(k + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6; }).length;
    let grupos = {};
    const chaveG = k => { if (S.f.visao === 'mes') return k.slice(0, 7); if (S.f.visao === 'semana') { const dt = new Date(k + 'T12:00:00Z'); dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay()); return dt.toISOString().slice(0, 10); } return k; };
    const fonte = S.f.visao === 'mes' ? [] : dias;
    if (S.f.visao === 'mes') for (const m of S.idx.meses || []) { const dm = (await docCliente(m)).aud; if (dm) Object.entries(dm.dias || {}).forEach(x => fonte.push(x)); }
    fonte.forEach(([k, v]) => { const g = chaveG(k); grupos[g] = (grupos[g] || [0, 0, 0]).map((x, i) => x + v[i]); });
    const gs = Object.entries(grupos).sort();
    const lbl = k => S.f.visao === 'mes' ? mesLbl(k) : S.f.visao === 'semana' ? 'Sem. ' + k.slice(8, 10) + '/' + k.slice(5, 7) : k.slice(8, 10) + '/' + k.slice(5, 7);
    const linhaTab = (mapa, nomes) => Object.entries(mapa || {}).map(([k, v]) => [esc((nomes || {})[k] || k), n(soma(v)), n(v[0]), n(v[1]), pct(v[1], v[0] + v[1])]).sort((a, b) => +b[1].replace(/\D/g, '') - +a[1].replace(/\D/g, ''));
    $('conteudo').innerHTML = !tot ? vazio('Sem auditorias no período. Envie a Exportação de Inspeções em Administração › Atualizar bases.') : `
      <p class="contexto">Cliente Amazon · inspeções realizadas por <b>${esc(d.inspetor || 'Miguel de Sousa Cardoso')}</b> · resultado conforme a situação de validação</p>
      <div class="cards">
        ${card('Inspeções realizadas', n(tot))}
        ${card('Aprovadas', n(t[0]), pct(t[0], t[0] + t[1]))}
        ${card('Reprovadas', n(t[1]), pct(t[1], t[0] + t[1]))}
        ${card('Aguardando validação', n(t[2]))}
        ${card('Média por dia útil', diasUteis ? dec(tot / diasUteis) : '—', diasUteis + ' dias com inspeção')}
        ${card('Veículos sem cadastro', n(d.semCadastro || 0), 'placa genérica ASDFG')}
      </div>
      ${painel('Inspeções ' + (S.f.visao === 'dia' ? 'por dia' : S.f.visao === 'semana' ? 'por semana (domingo a sábado)' : 'por mês'), canvas('gAud', 280))}
      <div class="grade2">
        ${painel('Por tipo de equipamento', tabela(['Tipo', 'Inspeções', 'Aprovadas', 'Reprovadas', '% reprovação'], linhaTab(d.tipoEq, d.tipoEqN)))}
        ${painel('Por transportadora', tabela(['Transportadora', 'Inspeções', 'Aprovadas', 'Reprovadas', '% reprovação'], linhaTab(d.transp, d.transpN)), '', 'uma inspeção com mais de uma unidade conta em cada uma')}
      </div>`;
    if (tot) grafico('gAud', { type: 'bar', stacked: true, data: { labels: gs.map(x => lbl(x[0])), datasets: [
      { label: 'Aprovadas', data: gs.map(x => x[1][0]), backgroundColor: ST.ok }, { label: 'Reprovadas', data: gs.map(x => x[1][1]), backgroundColor: ST.rp }, { label: 'Aguardando', data: gs.map(x => x[1][2]), backgroundColor: ST.ag }] } });
  };

  TELAS['cliente.ocorrencias'] = async () => {
    const c = await docCliente(S.mes); const d = c.ocorr || {};
    filtros(['cli']);
    const cli = S.f.cli;
    const tot = Object.entries(d.total || {}).filter(([cc]) => cli === 'all' || cc === cli);
    const t = tot.reduce((a, [, v]) => [a[0] + v[0], a[1] + v[1]], [0, 0]);
    const junta = campo => { let l = []; Object.entries(d[campo] || {}).forEach(([cc, x]) => { if (cli === 'all' || cc === cli) l = Dados.somar(l.length ? l : null, x) || x; }); return (l || []).slice(0, 15); };
    const tipos = junta('tipos'), grupos = junta('grupos');
    $('conteudo').innerHTML = `
      <div class="cards">${card('Ocorrências', n(t[0]), 'pela data da ocorrência')}${card('Expurgadas', n(t[1]), pct(t[1], t[0]))}${card('Válidas', n(t[0] - t[1]))}</div>
      <div class="grade2">
        ${painel('Por cliente', canvas('gCli', Math.max(160, tot.length * 40)))}
        ${painel('Ranking de grupos', canvas('gGrupo', Math.max(160, grupos.length * 30)))}
      </div>
      ${painel('Ranking de tipos de ocorrência' + (cli === 'all' ? ' (todos os clientes)' : ' · ' + cliLbl(cli)), canvas('gTipo', Math.max(220, tipos.length * 28)), '', 'válidas + expurgadas')}
      ${painel('Ocorrências por mês', canvas('gEvo', 250))}`;
    grafico('gCli', { type: 'bar', stacked: true, options: { indexAxis: 'y' }, data: { labels: tot.map(x => cliLbl(x[0])), datasets: [{ label: 'Válidas', data: tot.map(x => x[1][0] - x[1][1]), backgroundColor: COR_TIME }, { label: 'Expurgadas', data: tot.map(x => x[1][1]), backgroundColor: COR_OUTROS }] } });
    const barras = (id, l) => grafico(id, { type: 'bar', stacked: true, options: { indexAxis: 'y' }, data: { labels: l.map(x => x.k), datasets: [{ label: 'Válidas', data: l.map(x => x.v), backgroundColor: COR_TIME }, { label: 'Expurgadas', data: l.map(x => x.n - x.v), backgroundColor: COR_OUTROS }] } });
    barras('gGrupo', grupos); barras('gTipo', tipos);
    const clis = cli === 'all' ? Object.keys(CFG.clientes) : [cli];
    const s = await serie(dd => (dd.ocorr || {}).total || {});
    grafico('gEvo', { type: 'line', data: { labels: s.map(x => mesCurto(x[0])), datasets: clis.filter(cc => s.some(x => x[1][cc])).map(cc => ({ label: cliLbl(cc), data: s.map(x => (x[1][cc] || [0])[0]), borderColor: corCli(cc) })) } });
  };

  function heatmap(heat) {
    const max = Math.max(...heat, 1); const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const horas = []; for (let h = 6; h <= 21; h++) horas.push(h);
    const cor = v => { if (!v) return '#f4f6f8'; const steps = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e']; return steps[Math.min(steps.length - 1, Math.floor(v / max * steps.length))]; };
    return `<div class="heat"><div></div>${horas.map(h => `<div class="hh">${h}h</div>`).join('')}${dias.map((dn, d) => `<div class="hd">${dn}</div>` + horas.map(h => { const v = heat[d * 24 + h] || 0; return `<div class="hc" style="background:${cor(v)};color:${v / max > .55 ? '#fff' : '#1d2733'}" title="${dn} ${h}h: ${v} chats">${v || ''}</div>`; }).join('')).join('')}</div>`;
  }
  TELAS['cliente.atendimento'] = async () => {
    const c = await docCliente(S.mes); const d = c.octa || {};
    filtros([]);
    if (!d.total) { $('conteudo').innerHTML = vazio('Sem base do Octadesk no período.'); return; }
    const sat = Object.entries(d.satisf || {}).map(([k, v]) => [(d.satisfN || {})[k] || k, v]).sort((a, b) => b[1] - a[1]);
    const nr = sat.filter(([k]) => /n[aã]o respondeu|n[aã]o enviado/i.test(k)).reduce((a, x) => a + x[1], 0);
    const resp = (d.realizadas || 0) - nr; const satisf = sat.filter(([k]) => /^satisfeit/i.test(k)).reduce((a, x) => a + x[1], 0);
    const cl = Object.entries(d.cliente || {}).sort((a, b) => b[1] - a[1]); const cn = Object.entries(d.canal || {}).sort((a, b) => b[1] - a[1]);
    $('conteudo').innerHTML = `
      <div class="cards">
        ${card('Chats recebidos', n(d.total))}
        ${card('Realizados', n(d.realizadas))}
        ${card('Perdidos', n(d.perdidas || 0), pct(d.perdidas || 0, d.total))}
        ${card('Resposta da pesquisa', pct(resp, d.realizadas), n(resp) + ' respondidas')}
        ${card('Satisfeitos', pct(satisf, resp), 'das pesquisas respondidas')}
        ${card('Tempo médio de atendimento', d.tmaN ? dec(d.tmaSoma / d.tmaN / 60) + ' min' : '—', 'tempo com o agente')}
      </div>
      <div class="grade3">
        ${painel('Pesquisa de satisfação', canvas('gSat', 200))}
        ${painel('Por cliente', canvas('gCl', Math.max(160, cl.length * 34)), '', cl.length === 1 && cl[0][0] === 'nao_identificado' ? 'cliente virá da coluna Tag' : '')}
        ${painel('Por canal', canvas('gCanal', 160))}
      </div>
      ${painel('Chats por horário do dia', canvas('gHora', 220))}
      ${painel('Mapa de calor: dia da semana × hora', heatmap(d.heat || []), '', 'número de chats recebidos')}
      ${painel('Chats por mês', canvas('gEvo', 240))}`;
    grafico('gSat', { type: 'bar', options: { indexAxis: 'y' }, data: { labels: sat.map(x => x[0]), datasets: [{ label: 'Chats', data: sat.map(x => x[1]), backgroundColor: sat.map(x => /^satisfeit/i.test(x[0]) ? ST.ok : /insatisf/i.test(x[0]) ? ST.rp : COR_OUTROS) }] } });
    grafico('gCl', { type: 'bar', options: { indexAxis: 'y' }, data: { labels: cl.map(x => cliLbl(x[0])), datasets: [{ label: 'Chats', data: cl.map(x => x[1]), backgroundColor: cl.map(x => corCli(x[0])) }] } });
    grafico('gCanal', { type: 'bar', options: { indexAxis: 'y' }, data: { labels: cn.map(x => (d.canalN || {})[x[0]] || x[0]), datasets: [{ label: 'Chats', data: cn.map(x => x[1]), backgroundColor: COR_TIME }] } });
    const hs = []; for (let h = 6; h <= 21; h++) hs.push(h);
    grafico('gHora', { type: 'bar', data: { labels: hs.map(h => h + 'h'), datasets: [{ label: 'Chats', data: hs.map(h => (d.hora || [])[h] || 0), backgroundColor: COR_TIME }] } });
    const s = await serie(dd => dd.octa || {});
    grafico('gEvo', { type: 'bar', stacked: true, data: { labels: s.map(x => mesCurto(x[0])), datasets: [{ label: 'Realizados', data: s.map(x => x[1].realizadas || 0), backgroundColor: COR_TIME }, { label: 'Perdidos', data: s.map(x => x[1].perdidas || 0), backgroundColor: ST.rp }] } });
  };

  TELAS['cliente.cadastros'] = async () => {
    filtros([]);
    const c = await docCliente(S.mes); const d = c.cad || {};
    if (!d.equip && !d.cond) { $('conteudo').innerHTML = vazio('Aguardando as bases de fechamento de condutores e equipamentos. Envie em Administração › Atualizar bases, escolhendo o mês de fechamento.'); return; }
    const bloco = (rot, m, inat) => painel(rot, tabela(['Cliente', 'Ativos', 'Inativos', 'Novos cadastros no mês', 'Inativações no mês'],
      Object.entries(m || {}).map(([cc, v]) => [bolinha(corCli(cc)) + esc(cliLbl(cc)), n(v[0]), n(v[1]), n(v[2]), inat && inat[cc] != null ? n(inat[cc]) : '—'])), '', 'foto do fechamento do mês');
    $('conteudo').innerHTML = (d.cond ? bloco('Condutores', d.cond, d.condInat) : '') + (d.equip ? bloco('Equipamentos', d.equip, d.equipInat) : '') +
      '<p class="rodape-nota">Inativação no mês = ativo no fechamento anterior e inativo no fechamento atual. Aparece a partir do segundo fechamento enviado.</p>';
  };

  // =====================================================================
  // GESTÃO TIME
  // =====================================================================
  function metricas(p, bh, mes) {
    const v = m => somaVet(filtraCT((p[m] || {}).val, 'all', 'all'), 2);
    const c = v('docCond'), e = v('docVeic');
    const sla = ((p.docCond || {}).sla || []).concat((p.docVeic || {}).sla || []);
    const o = p.octa || {}; const sat = Object.entries(o.satisf || {}).map(([k, x]) => [(o.satisfN || {})[k] || k, x]);
    const nr = sat.filter(([k]) => /n[aã]o respondeu|n[aã]o enviado/i.test(k)).reduce((a, x) => a + x[1], 0);
    const satisf = sat.filter(([k]) => /^satisfeit/i.test(k)).reduce((a, x) => a + x[1], 0);
    const tr = soma(Object.values((p.docTransp || {}).cad || {}).map(soma));
    let bhF = null, bhV = null;
    if (bh && bh.meses && !mes.startsWith('ano-')) { bhF = bh.meses[mes]; const ms = Object.keys(bh.meses).sort(); const i = ms.indexOf(mes); if (i > 0 && bhF != null) bhV = bhF - bh.meses[ms[i - 1]]; }
    if (bh && bh.meses && mes.startsWith('ano-')) { const ms = Object.keys(bh.meses).filter(m => m.startsWith(mes.slice(4))).sort(); if (ms.length) bhF = bh.meses[ms[ms.length - 1]]; }
    return { cond: c[0] + c[1], veic: e[0] + e[1], docs: c[0] + c[1] + e[0] + e[1], rp: c[1] + e[1], sla: mediana(sla), sla8: ate(sla, 9), transp: tr,
      chats: o.realizadas || 0, resp: (o.realizadas || 0) - nr, satisf, tma: o.tmaN ? o.tmaSoma / o.tmaN / 60 : null, emails: p.emails || 0,
      ocCad: (p.ocorr || {}).cad || 0, ocExp: (p.ocorr || {}).exp || 0, bhF, bhV };
  }
  const LINHAS_METR = [
    ['Documentos validados (condutor + veículo)', m => n(m.docs), 'docs'], ['· Condutor', m => n(m.cond), 'cv__all__all'], ['· Veículo', m => n(m.veic), 'vv__all__all'],
    ['Taxa de reprovação', m => pct(m.rp, m.docs)], ['SLA mediano (horas úteis)', m => m.sla == null ? '—' : dec(m.sla)], ['Validados em até 1 dia útil (9 h)', m => m.sla8 == null ? '—' : pct(m.sla8, 1)],
    ['Documentos de transportador cadastrados', m => n(m.transp), 'tc__all__all'], ['Chats realizados', m => n(m.chats), 'chats'], ['Satisfeitos (das respondidas)', m => pct(m.satisf, m.resp), 'satisf'],
    ['Resposta da pesquisa', m => pct(m.resp, m.chats)], ['Tempo médio de atendimento', m => m.tma == null ? '—' : dec(m.tma) + ' min'], ['E-mails', m => n(m.emails), 'emails'],
    ['Ocorrências cadastradas', m => n(m.ocCad), 'oc'], ['Ocorrências expurgadas', m => n(m.ocExp)], ['Banco de horas no fechamento', m => hm(m.bhF)], ['Variação do banco no mês', m => hm(m.bhV)]
  ];

  TELAS['time.resumo'] = async () => {
    filtros([filtroPessoa()]);
    const rk = await docRanking(S.mes);
    if (S.admin && S.f.pessoa === 'all') {
      const ms = []; for (const p of S.eq.pessoas) ms.push(metricas(await docPessoa(p.chave, S.mes), await docBH(p.chave), S.mes));
      $('conteudo').innerHTML = painel('Resumo do time · ' + mesLbl(S.mes), tabela(['Indicador'].concat(S.eq.pessoas.map(p => bolinha(COR_PESSOA[p.chave] || COR_OUTROS) + esc(p.nome))),
        LINHAS_METR.map(([rot, f]) => [rot].concat(ms.map(f)))), '', 'escolha uma pessoa no filtro para ver a tela dela') +
        `<div class="grade3">${[['Documentos validados', 'docs'], ['Chats realizados', 'chats'], ['E-mails', 'emails']].map(([t, k]) => painel(t, rankingNomes(S.eq.pessoas.map((p, i) => ({ nome: p.nome, v: k === 'docs' ? ms[i].docs : k === 'chats' ? ms[i].chats : ms[i].emails, cor: COR_PESSOA[p.chave] })))) ).join('')}</div>`;
      return;
    }
    const ch = S.admin ? S.f.pessoa : S.chave;
    const p = await docPessoa(ch, S.mes); const m = metricas(p, await docBH(ch), S.mes); const fl = Motor.achatar(p);
    const badge = k => { const ps = posicao(rk[k], fl[k]); return ps && fl[k] ? `<span class="pos">${ps.pos}º de ${ps.de}</span>` : ''; };
    const todos = {}; if (S.admin) for (const pp of S.eq.pessoas) todos[pp.chave] = Motor.achatar(await docPessoa(pp.chave, S.mes));
    const blocoRk = k => S.admin ? rankingNomes(S.eq.pessoas.map(pp => ({ nome: pp.nome, v: todos[pp.chave][k] || 0, cor: COR_PESSOA[pp.chave] }))) : rankingAnon(rk[k], fl[k]);
    $('conteudo').innerHTML = `<p class="contexto">${S.admin ? esc(nomePessoa(ch)) + ' · ' : ''}${mesLbl(S.mes)}</p>
      <div class="cards">
        ${card('Documentos validados', n(m.docs), `condutor ${n(m.cond)} · veículo ${n(m.veic)}`, badge('docs'))}
        ${card('Taxa de reprovação', pct(m.rp, m.docs), n(m.rp) + ' reprovados')}
        ${card('SLA mediano', m.sla == null ? '—' : dec(m.sla) + ' h', m.sla8 == null ? '' : pct(m.sla8, 1) + ' em até 1 dia útil (9 h)')}
        ${card('Doc. de transportador', n(m.transp), 'cadastrados', badge('tc__all__all'))}
        ${card('Chats realizados', n(m.chats), m.tma == null ? '' : 'TMA ' + dec(m.tma) + ' min', badge('chats'))}
        ${card('Satisfeitos', pct(m.satisf, m.resp), `${n(m.satisf)} de ${n(m.resp)} respondidas · resposta ${pct(m.resp, m.chats)}`, badge('satisf'))}
        ${card('E-mails', n(m.emails), '', badge('emails'))}
        ${card('Ocorrências', n(m.ocCad), 'cadastradas · ' + n(m.ocExp) + ' expurgadas', badge('oc'))}
        ${card('Banco de horas', hm(m.bhF), m.bhV == null ? 'saldo no fechamento' : 'variação no mês ' + hm(m.bhV))}
      </div>
      <div class="grade3">
        ${[['Documentos validados', 'docs'], ['Chats realizados', 'chats'], ['E-mails', 'emails']].map(([t, k]) => painel(t + ' · ranking', blocoRk(k))).join('')}
      </div>`;
  };

  TELAS['time.documentos'] = async () => {
    const base = S.f.base === 'insp' || BASES_DOC.some(b => b[0] === S.f.base) ? S.f.base : 'docCond';
    const c = await docCliente(S.mes); const T = (c[base] || {}).tipos || {};
    filtros(['cli', filtroTipo(T), filtroPessoa()], botoes('fBase', BASES_DOC.concat([['insp', 'Inspeções']]), base));
    const cli = S.f.cli, tipo = S.f.tipo;
    const pre = { docCond: 'cv', docVeic: 'vv', docTransp: 'tc', insp: 'iv' }[base];
    const chaveRk = pre + '__' + cli + '__' + tipo;
    const rk = await docRanking(S.mes);
    const pessoas = S.admin && S.f.pessoa === 'all' ? S.eq.pessoas : [S.eq.pessoas.find(p => p.chave === (S.admin ? S.f.pessoa : S.chave))].filter(Boolean);
    const dados = {}; for (const p of S.eq.pessoas.filter(pp => S.admin || pp.chave === S.chave)) dados[p.chave] = await docPessoa(p.chave, S.mes);
    const resumo = ch => {
      const d = dados[ch][base] || {};
      if (base === 'docTransp') { const l = filtraCT(d.cad, cli, tipo); return { tot: l.reduce((a, x) => a + x[2], 0), ap: null, rp: null, sla: [], porTipo: l.reduce((o, [, t, x]) => (o[t] = (o[t] || 0) + x, o), {}) }; }
      const l = filtraCT(d.val, cli, tipo); const s = somaVet(l, 2);
      return { tot: s[0] + s[1], ap: s[0], rp: s[1], sla: cli === 'all' && tipo === 'all' ? (d.sla || []) : null, porTipo: l.reduce((o, [, t, x]) => (o[t] = (o[t] || 0) + x[0] + x[1], o), {}), motivos: d.motivos || [] };
    };
    // participação time × outras pessoas (visão cliente, sem nomes)
    const dc = c[base] || {}; let outros = 0, doTime = 0;
    if (base === 'docTransp') filtraCT(dc.cad, cli, tipo).forEach(([, , x]) => { doTime += x[0]; outros += x[1]; });
    else filtraCT(dc.val, cli, tipo).forEach(([, , x]) => { doTime += x[0] + x[1]; outros += x[2] + x[3]; });
    const rotVerbo = base === 'docTransp' ? 'cadastrados' : 'validados';
    let html = '';
    if (pessoas.length === 1) {
      const p = pessoas[0], r = resumo(p.chave), ps = posicao(rk[chaveRk], r.tot);
      const tops = Object.entries(r.porTipo).sort((a, b) => b[1] - a[1]);
      html += `<p class="contexto">${S.admin ? esc(p.nome) + ' · ' : ''}${mesLbl(S.mes)}</p><div class="cards">
        ${card(base === 'docTransp' ? 'Documentos cadastrados' : 'Validados', n(r.tot), '', ps && r.tot ? `<span class="pos">${ps.pos}º de ${ps.de}</span>` : '')}
        ${r.ap != null ? card('Aprovados', n(r.ap)) + card('Reprovados', n(r.rp), pct(r.rp, r.tot) + ' de reprovação') : ''}
        ${r.sla ? card('SLA mediano', r.sla.length ? dec(mediana(r.sla)) + ' h' : '—', r.sla.length ? pct(ate(r.sla, 9), 1) + ' em até 1 dia útil (9 h)' : '') : ''}
        ${card('Time × outras pessoas', pct(doTime, doTime + outros), `do total ${rotVerbo} no filtro · outras pessoas ${n(outros)}`)}
      </div>
      <div class="grade2">
        ${painel('Ranking do time' + (cli !== 'all' || tipo !== 'all' ? ' no filtro' : ''), S.admin ? rankingNomes(S.eq.pessoas.map(pp => ({ nome: pp.nome, v: resumo(pp.chave).tot, cor: COR_PESSOA[pp.chave] }))) : rankingAnon(rk[chaveRk], r.tot))}
        ${painel('Seus tipos de documento', canvas('gTipos', Math.max(180, tops.length * 28)))}
      </div>
      ${r.motivos && base !== 'insp' ? painel('Principais motivos de reprovação', tabela(['Motivo', 'Documentos'], r.motivos.slice(0, 12).map(x => [esc(x.k), n(x.n)]), { vazio: 'Nenhuma reprovação no período.' }), '', 'todos os clientes e tipos') : ''}
      ${painel('Evolução mensal', canvas('gEvo', 240))}`;
      $('conteudo').innerHTML = html;
      grafico('gTipos', { type: 'bar', options: { indexAxis: 'y' }, data: { labels: tops.map(x => T[x[0]] || x[0]), datasets: [{ label: rotVerbo, data: tops.map(x => x[1]), backgroundColor: COR_PESSOA[p.chave] }] } });
      const s = await seriePessoa(p.chave, d => { const x = d[base] || {}; return base === 'docTransp' ? filtraCT(x.cad, cli, tipo).reduce((a, y) => a + y[2], 0) : somaVet(filtraCT(x.val, cli, tipo), 2); });
      grafico('gEvo', base === 'docTransp' ? { type: 'bar', data: { labels: s.map(x => mesCurto(x[0])), datasets: [{ label: 'Cadastrados', data: s.map(x => x[1]), backgroundColor: COR_PESSOA[p.chave] }] } }
        : { type: 'bar', stacked: true, data: { labels: s.map(x => mesCurto(x[0])), datasets: [{ label: 'Aprovados', data: s.map(x => x[1][0]), backgroundColor: COR_PESSOA[p.chave] }, { label: 'Reprovados', data: s.map(x => x[1][1]), backgroundColor: ST.rp }] } });
      return;
    }
    // admin, time todo
    const rs = S.eq.pessoas.map(p => Object.assign({ p }, resumo(p.chave)));
    const tiposTodos = {}; rs.forEach(r => Object.entries(r.porTipo).forEach(([t, x]) => tiposTodos[t] = (tiposTodos[t] || 0) + x));
    const tt = Object.entries(tiposTodos).sort((a, b) => b[1] - a[1]).slice(0, 15);
    const motivos = []; rs.forEach(r => (r.motivos || []).slice(0, 8).forEach(x => motivos.push([bolinha(COR_PESSOA[r.p.chave]) + esc(r.p.nome), esc(x.k), n(x.n)])));
    $('conteudo').innerHTML = `
      <div class="cards">${card('Time', n(doTime), pct(doTime, doTime + outros) + ' do total ' + rotVerbo)}${card('Outras pessoas', n(outros), pct(outros, doTime + outros))}</div>
      ${painel('Por pessoa', tabela(['Pessoa', rotVerbo[0].toUpperCase() + rotVerbo.slice(1), 'Aprovados', 'Reprovados', 'Reprovação', 'SLA mediano (h úteis)', 'Em até 1 dia útil'],
        rs.map(r => [bolinha(COR_PESSOA[r.p.chave]) + esc(r.p.nome), n(r.tot), r.ap == null ? '—' : n(r.ap), r.rp == null ? '—' : n(r.rp), r.ap == null ? '—' : pct(r.rp, r.tot), r.sla && r.sla.length ? dec(mediana(r.sla)) : '—', r.sla && r.sla.length ? pct(ate(r.sla, 9), 1) : '—'])
          .concat([[bolinha(COR_OUTROS) + 'Outras pessoas', n(outros), '', '', '', '', '']])))}
      <div class="grade2">
        ${painel('Ranking do time', rankingNomes(rs.map(r => ({ nome: r.p.nome, v: r.tot, cor: COR_PESSOA[r.p.chave] }))))}
        ${painel('Ranking de tipos (time)', canvas('gTipos', Math.max(180, tt.length * 28)))}
      </div>
      ${base !== 'docTransp' && base !== 'insp' ? painel('Principais motivos de reprovação por pessoa', tabela(['Pessoa', 'Motivo', 'Documentos'], motivos, { texto: [1], vazio: 'Nenhuma reprovação no período.' }), '', 'todos os clientes e tipos') : ''}
      ${painel('Evolução mensal por pessoa', canvas('gEvo', 260))}`;
    grafico('gTipos', { type: 'bar', stacked: true, options: { indexAxis: 'y' }, data: { labels: tt.map(x => T[x[0]] || x[0]), datasets: rs.map(r => ({ label: r.p.nome, data: tt.map(x => r.porTipo[x[0]] || 0), backgroundColor: COR_PESSOA[r.p.chave] })) } });
    const ds = []; for (const r of rs) { const s = await seriePessoa(r.p.chave, d => { const x = d[base] || {}; return base === 'docTransp' ? filtraCT(x.cad, cli, tipo).reduce((a, y) => a + y[2], 0) : soma(somaVet(filtraCT(x.val, cli, tipo), 2)); }); ds.push({ label: r.p.nome, data: s.map(x => x[1]), borderColor: COR_PESSOA[r.p.chave], _l: s.map(x => mesCurto(x[0])) }); }
    grafico('gEvo', { type: 'line', data: { labels: (ds[0] || {})._l || [], datasets: ds } });
  };

  TELAS['time.atendimento'] = async () => {
    filtros([filtroPessoa(), selecao('fSatisf', 'Comentários', [['all', 'Todos'], ['satisf', 'Satisfeitos'], ['insatisf', 'Insatisfeitos']], S.f.satisf)]);
    const rk = await docRanking(S.mes);
    const ps = S.admin && S.f.pessoa === 'all' ? S.eq.pessoas : [S.eq.pessoas.find(p => p.chave === (S.admin ? S.f.pessoa : S.chave))].filter(Boolean);
    const ms = {}, docs = {}; for (const p of ps) { docs[p.chave] = await docPessoa(p.chave, S.mes); ms[p.chave] = metricas(docs[p.chave], null, S.mes); }
    const coms = []; ps.forEach(p => ((docs[p.chave].octa || {}).comentarios || []).forEach(x => coms.push(Object.assign({ p }, x))));
    const fc = coms.filter(x => S.f.satisf === 'all' || (S.f.satisf === 'satisf' ? /^satisfeit/i.test(x.s) : /insatisf/i.test(x.s))).sort((a, b) => b.d.localeCompare(a.d));
    const lista = fc.length ? `<ul class="coment">${fc.map(x => `<li><span class="tag ${/insatisf/i.test(x.s) ? 'rp' : /^satisfeit/i.test(x.s) ? 'ok' : ''}">${esc(x.s)}</span><p>“${esc(x.c)}”</p><small>${x.d.split('-').reverse().join('/')}${S.admin ? ' · ' + esc(x.p.nome) : ''}</small></li>`).join('')}</ul>` : vazio('Nenhum comentário no período.');
    if (ps.length === 1) {
      const p = ps[0], m = ms[p.chave], fl = Motor.achatar(docs[p.chave]);
      const pos = k => { const x = posicao(rk[k], fl[k]); return x && fl[k] ? `<span class="pos">${x.pos}º de ${x.de}</span>` : ''; };
      $('conteudo').innerHTML = `<p class="contexto">${S.admin ? esc(p.nome) + ' · ' : ''}${mesLbl(S.mes)}</p><div class="cards">
        ${card('Chats realizados', n(m.chats), '', pos('chats'))}${card('Satisfeitos', pct(m.satisf, m.resp), n(m.satisf) + ' chats', pos('satisf'))}
        ${card('Resposta da pesquisa', pct(m.resp, m.chats))}${card('Tempo médio de atendimento', m.tma == null ? '—' : dec(m.tma) + ' min')}</div>
        <div class="grade2">${painel('Ranking de chats', S.admin ? '<div id="rkAdm"></div>' : rankingAnon(rk.chats, fl.chats))}
        ${painel('Comentários da pesquisa', lista)}</div>${painel('Chats por mês', canvas('gEvo', 220))}`;
      if (S.admin) { const it = []; for (const pp of S.eq.pessoas) it.push({ nome: pp.nome, v: metricas(await docPessoa(pp.chave, S.mes), null, S.mes).chats, cor: COR_PESSOA[pp.chave] }); $('rkAdm').outerHTML = rankingNomes(it); }
      const s = await seriePessoa(p.chave, d => (d.octa || {}).realizadas || 0);
      grafico('gEvo', { type: 'bar', data: { labels: s.map(x => mesCurto(x[0])), datasets: [{ label: 'Chats', data: s.map(x => x[1]), backgroundColor: COR_PESSOA[p.chave] }] } });
      return;
    }
    const c = await docCliente(S.mes);
    $('conteudo').innerHTML = painel('Por pessoa · ' + mesLbl(S.mes), tabela(['Pessoa', 'Chats realizados', 'Satisfeitos (das respondidas)', 'Resposta da pesquisa', 'Tempo médio (min)'],
        ps.map(p => { const m = ms[p.chave]; return [bolinha(COR_PESSOA[p.chave]) + esc(p.nome), n(m.chats), pct(m.satisf, m.resp), pct(m.resp, m.chats), m.tma == null ? '—' : dec(m.tma)]; })
          .concat([[bolinha(COR_OUTROS) + 'Outras pessoas', n((c.octa || {}).realizadasOutros || 0), '', '', '']]))) +
      `<div class="grade2">${painel('Ranking de chats', rankingNomes(ps.map(p => ({ nome: p.nome, v: ms[p.chave].chats, cor: COR_PESSOA[p.chave] }))))}${painel('Comentários da pesquisa', lista)}</div>${painel('Chats por mês', canvas('gEvo', 240))}`;
    const ds = []; let lb = []; for (const p of ps) { const s = await seriePessoa(p.chave, d => (d.octa || {}).realizadas || 0); lb = s.map(x => mesCurto(x[0])); ds.push({ label: p.nome, data: s.map(x => x[1]), borderColor: COR_PESSOA[p.chave] }); }
    grafico('gEvo', { type: 'line', data: { labels: lb, datasets: ds } });
  };

  TELAS['time.emails'] = async () => {
    filtros([]);
    const rk = await docRanking(S.mes); const ps = pessoasVisiveis();
    const ds = []; let lb = [];
    for (const p of ps) { const s = await seriePessoa(p.chave, d => d.emails || 0); lb = s.map(x => mesCurto(x[0])); ds.push({ label: S.admin ? p.nome : 'Você', data: s.map(x => x[1]), borderColor: COR_PESSOA[p.chave], backgroundColor: COR_PESSOA[p.chave] }); }
    let rkHtml;
    if (S.admin) { const it = []; for (const p of ps) it.push({ nome: p.nome, v: (await docPessoa(p.chave, S.mes)).emails || 0, cor: COR_PESSOA[p.chave] }); rkHtml = rankingNomes(it); }
    else rkHtml = rankingAnon(rk.emails, (await docPessoa(S.chave, S.mes)).emails || 0);
    $('conteudo').innerHTML = `<div class="grade2">${painel('Ranking de e-mails · ' + mesLbl(S.mes), rkHtml)}${painel('E-mails por mês', canvas('gEvo', 260))}</div>`;
    grafico('gEvo', S.admin ? { type: 'line', data: { labels: lb, datasets: ds } } : { type: 'bar', data: { labels: lb, datasets: ds } });
  };

  TELAS['time.bh'] = async () => {
    filtros([]);
    const lista = S.admin ? (S.eq.bh || []) : (S.eq.bh || []).filter(p => p.chave === S.chave);
    const docs = []; for (const p of lista) { const d = await docBH(p.chave); if (d) docs.push({ p, d }); }
    if (!docs.length) { $('conteudo').innerHTML = vazio('Banco de horas ainda não carregado.'); return; }
    const semanas = [...new Set(docs.flatMap(x => Object.keys(x.d.semanas || {})))].sort();
    const meses = [...new Set(docs.flatMap(x => Object.keys(x.d.meses || {})))].sort();
    const lblS = s => s.slice(8, 10) + '/' + s.slice(5, 7);
    const varTxt = (d, i) => { const a = d.meses[meses[i]], b = i ? d.meses[meses[i - 1]] : null; return a != null && b != null ? `<small class="var">${hm(a - b)}</small>` : ''; };
    const linhas = meses.map((m, i) => [mesLbl(m)].concat(docs.map(({ d }) => d.meses[m] == null ? '—' : hm(d.meses[m]) + ' ' + varTxt(d, i))));
    $('conteudo').innerHTML = `${painel('Evolução semanal do banco de horas', canvas('gSem', 300), '', 'saldo em cada domingo (hh:mm)')}
      ${painel('Fechamento mensal', tabela(['Mês'].concat(docs.map(({ p }) => bolinha(COR_PESSOA[p.chave] || COR_OUTROS) + esc(S.admin ? p.nome : 'Você'))), linhas), '', 'saldo no último dia útil do mês · em cinza, a variação sobre o mês anterior')}
      ${painel('Saldo no fechamento por mês', canvas('gMes', 260))}`;
    const todos = docs.flatMap(({ d }) => Object.values(d.semanas || {}).concat(Object.values(d.meses || {})));
    const passo = Math.max(60, Math.ceil((Math.max(0, ...todos) - Math.min(0, ...todos)) / 8 / 60) * 60);
    const fmtEixo = { ticks: { stepSize: passo, callback: v => hm(v) } };
    const tt = { callbacks: { label: c => ' ' + c.dataset.label + ': ' + hm(c.parsed.y) } };
    grafico('gSem', { type: 'line', options: { scales: { y: Object.assign({ beginAtZero: false, grid: { color: '#eef0f3' } }, fmtEixo) }, plugins: { tooltip: tt } }, data: { labels: semanas.map(lblS), datasets: docs.map(({ p, d }) => ({ label: S.admin ? p.nome : 'Você', data: semanas.map(s => d.semanas[s] == null ? null : d.semanas[s]), borderColor: COR_PESSOA[p.chave] || COR_OUTROS, spanGaps: false })) } });
    grafico('gMes', { type: 'bar', options: { scales: { y: Object.assign({ grid: { color: '#eef0f3' } }, fmtEixo) }, plugins: { tooltip: tt } }, data: { labels: meses.map(mesLbl), datasets: docs.map(({ p, d }) => ({ label: S.admin ? p.nome : 'Você', data: meses.map(m => d.meses[m] == null ? null : d.meses[m]), backgroundColor: COR_PESSOA[p.chave] || COR_OUTROS })) } });
  };

  // =====================================================================
  // ADMINISTRAÇÃO
  // =====================================================================
  const NOMES_BASE = { docCond: 'Documentos de condutor', docVeic: 'Documentos de veículo', docTransp: 'Documentos de transportador', insp: 'Inspeções', auditoria: 'Exportação de inspeções (auditoria)', ocorr: 'Ocorrências', octadesk: 'Octadesk', cadEquip: 'Cadastro de equipamentos', cadCond: 'Cadastro de condutores' };
  TELAS['admin.bases'] = async () => {
    const hoje = new Date(); const mesAnt = new Date(Date.UTC(hoje.getFullYear(), hoje.getMonth() - 1, 1)).toISOString().slice(0, 7);
    const at = S.idx.atualizado || {};
    $('conteudo').innerHTML = `
      ${painel('Enviar bases', `
        <p class="ajuda">Envie as planilhas exportadas (pode enviar várias de uma vez). O site reconhece cada base sozinho, calcula tudo no seu navegador e só grava os números consolidados — nenhuma planilha é guardada. Meses congelados não são alterados.</p>
        <div class="linha-form">
          <label class="fil">Arquivos <input type="file" id="arqs" multiple accept=".xlsx,.xls,.csv,.json"></label>
          <label class="fil">Mês de fechamento (bases de cadastro) <input type="month" id="mesFech" value="${mesAnt}"></label>
          <label class="fil">Considerar até <input type="month" id="mesFim" value="${mesAnt}"></label>
          <button class="btn primario" id="btnProc">Processar</button>
        </div>
        <div id="procMsg" class="msg"></div><div id="procRes"></div>`)}
      ${painel('Última atualização de cada base', tabela(['Base', 'Atualizada em'], Object.entries(NOMES_BASE).map(([k, t]) => [t, at[k] ? new Date(at[k]).toLocaleString('pt-BR') : '—']), { texto: [1] }))}`;
    let R = null, carga = null;
    $('btnProc').onclick = async () => {
      const fs = [...$('arqs').files]; if (!fs.length) { $('procMsg').textContent = 'Escolha os arquivos.'; return; }
      $('procRes').innerHTML = ''; $('procMsg').textContent = 'Lendo arquivos…';
      const json = fs.filter(f => /\.json$/i.test(f.name));
      if (json.length) { carga = JSON.parse(await json[0].text()); R = null; $('procMsg').textContent = ''; $('procRes').innerHTML = `<p>Carga inicial <b>${esc(json[0].name)}</b>: equipe, banco de horas, e-mails e ${(carga.resultado || {}).meses?.length || 0} meses de indicadores.</p><button class="btn primario" id="btnPub">Publicar carga</button>`; $('btnPub').onclick = publicarCarga; return; }
      const arquivos = []; for (const f of fs) arquivos.push({ nome: f.name, buffer: await f.arrayBuffer() });
      const w = new Worker('js/leitor.js');
      w.onmessage = ev => {
        const r = ev.data; if (r.progresso) { $('procMsg').textContent = r.progresso; return; }
        w.terminate();
        if (!r.ok) { $('procMsg').textContent = 'Erro: ' + r.erro; return; }
        R = r.R; $('procMsg').textContent = '';
        const fech = new Set(S.idx.fechados || []);
        $('procRes').innerHTML = tabela(['Arquivo', 'Base reconhecida', 'Linhas'], r.lidos.map(l => [esc(l.nome), l.tipo ? NOMES_BASE[l.tipo] : '<span class="erro">não reconhecida</span>', n(l.linhas)]), { texto: [1] }) +
          tabela(['Base', 'Linhas usadas (clientes e período)', 'Observação'], R.log.map(l => [NOMES_BASE[l.base === 'equip' ? 'cadEquip' : l.base === 'cond' ? 'cadCond' : l.base] || l.base, n(l.usadas || 0), l.erro || (l.ignoradas ? n(l.ignoradas) + ' chats de clientes fora da lista ignorados' : l.mes ? 'fechamento de ' + mesLbl(l.mes) : '')]), { texto: [2] }) +
          `<p>Meses calculados: ${R.meses.map(m => fech.has(m) ? `<s title="congelado">${mesLbl(m)}</s>` : mesLbl(m)).join(', ') || '—'}${R.meses.some(m => fech.has(m)) ? ' <small>(riscados = congelados, não serão alterados)</small>' : ''}</p>
          <button class="btn primario" id="btnPub">Publicar no site</button>`;
        $('btnPub').onclick = publicarR;
      };
      w.postMessage({ arquivos, cfg: CFG, equipe: S.eq.pessoas, opts: { mesFim: $('mesFim').value, mesFechamento: $('mesFech').value } }, arquivos.map(a => a.buffer));
    };
    const fim = res => { $('procMsg').textContent = 'Publicado. Meses atualizados: ' + (res.afetados.map(mesLbl).join(', ') || 'nenhum') + (res.pulados.length ? ' · congelados (não alterados): ' + res.pulados.map(mesLbl).join(', ') : ''); S.cache = {}; recarregarIndice(); };
    async function publicarR() { $('btnPub').disabled = true; try { fim(await Dados.publicar(R, t => $('procMsg').textContent = t)); } catch (e) { $('procMsg').textContent = 'Erro ao publicar: ' + e.message; } }
    async function publicarCarga() { $('btnPub').disabled = true; try { fim(await Dados.cargaInicial(carga, t => $('procMsg').textContent = t)); S.eq = await Dados.equipe(); } catch (e) { $('procMsg').textContent = 'Erro ao publicar: ' + e.message; } }
  };

  TELAS['admin.meses'] = async () => {
    const fech = new Set(S.idx.fechados || []); const ms = (S.idx.meses || []).slice().sort();
    $('conteudo').innerHTML = painel('Congelar meses', `<p class="ajuda">Mês congelado não muda mais quando novas bases são enviadas. Congele depois de conferir os números do fechamento.</p>` +
      tabela(['Mês', 'Situação', ''], ms.map(m => [mesLbl(m), fech.has(m) ? '<span class="tag">Congelado</span>' : 'Aberto', `<button class="btn" data-m="${m}" data-f="${fech.has(m) ? 0 : 1}">${fech.has(m) ? 'Reabrir' : 'Congelar'}</button>`]), { texto: [1] }));
    $('conteudo').querySelectorAll('button[data-m]').forEach(b => b.onclick = async () => { b.disabled = true; S.idx = await Dados.alternarFechado(b.dataset.m, b.dataset.f === '1'); render(); });
  };

  TELAS['admin.manuais'] = async () => {
    const ms = (S.idx.meses || []).slice().sort();
    const em = {}; for (const m of ms) { em[m] = {}; for (const p of S.eq.pessoas) em[m][p.chave] = (await Store.get('time', p.chave + '__' + m) || {}).emails || 0; }
    const bhs = {}; for (const p of S.eq.bh || []) bhs[p.chave] = (await Store.get('bh', p.chave)) || { semanas: {}, meses: {} };
    const sem = [...new Set(Object.values(bhs).flatMap(d => Object.keys(d.semanas || {})))].sort();
    const mfech = [...new Set(Object.values(bhs).flatMap(d => Object.keys(d.meses || {})))].sort();
    const inp = (cls, attrs, v) => `<input class="${cls}" ${attrs} value="${esc(v)}">`;
    const hmTxt = m => m == null ? '' : hm(m);
    $('conteudo').innerHTML = `
      ${painel('E-mails por pessoa', `<div class="tab-wrap"><table class="tab"><thead><tr><th>Mês</th>${S.eq.pessoas.map(p => `<th class="num">${esc(p.nome)}</th>`).join('')}<th></th></tr></thead><tbody>
        ${ms.concat(['novo']).map(m => `<tr><td>${m === 'novo' ? '<input type="month" id="emNovo">' : mesLbl(m)}</td>${S.eq.pessoas.map(p => `<td class="num">${inp('num', `data-m="${m}" data-c="${p.chave}" type="number" min="0"`, m === 'novo' ? '' : em[m][p.chave])}</td>`).join('')}<td><button class="btn" data-salvar-em="${m}">Salvar</button></td></tr>`).join('')}
        </tbody></table></div>`)}
      ${painel('Banco de horas · saldo semanal (domingo)', `<p class="ajuda">Use o formato hh:mm com sinal (ex.: -02:44, +12:32). Deixe em branco quando não houver saldo.</p><div class="tab-wrap"><table class="tab"><thead><tr><th>Domingo</th>${(S.eq.bh || []).map(p => `<th class="num">${esc(p.nome)}</th>`).join('')}</tr></thead><tbody>
        ${sem.concat(['novo']).map(s => `<tr><td>${s === 'novo' ? '<input type="date" id="semNova">' : s.split('-').reverse().join('/')}</td>${(S.eq.bh || []).map(p => `<td class="num">${inp('hm', `data-s="${s}" data-c="${p.chave}"`, s === 'novo' ? '' : hmTxt((bhs[p.chave].semanas || {})[s]))}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div>`)}
      ${painel('Banco de horas · fechamento mensal', `<div class="tab-wrap"><table class="tab"><thead><tr><th>Mês</th>${(S.eq.bh || []).map(p => `<th class="num">${esc(p.nome)}</th>`).join('')}</tr></thead><tbody>
        ${mfech.concat(['novo']).map(m => `<tr><td>${m === 'novo' ? '<input type="month" id="fechNovo">' : mesLbl(m)}</td>${(S.eq.bh || []).map(p => `<td class="num">${inp('hm', `data-f="${m}" data-c="${p.chave}"`, m === 'novo' ? '' : hmTxt((bhs[p.chave].meses || {})[m]))}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div><button class="btn primario" id="btnBH">Salvar banco de horas</button><span id="bhMsg" class="msg"></span>`)}`;
    $('conteudo').querySelectorAll('[data-salvar-em]').forEach(b => b.onclick = async () => {
      let m = b.dataset.salvarEm; if (m === 'novo') m = $('emNovo').value; if (!m) return alert('Escolha o mês.');
      const v = {}; $('conteudo').querySelectorAll(`input[data-m="${b.dataset.salvarEm}"]`).forEach(i => v[i.dataset.c] = +i.value || 0);
      b.disabled = true; await Dados.salvarEmails(m, v); S.cache = {}; await recarregarIndice(true); render();
    });
    const lerHM = t => { t = String(t || '').trim(); if (!t) return null; const mm = t.match(/^([+-])?\s*(\d{1,3}):(\d{2})$/); if (!mm) throw new Error('Valor inválido: ' + t); const v = (+mm[2]) * 60 + (+mm[3]); return mm[1] === '-' ? -v : v; };
    $('btnBH').onclick = async () => {
      try {
        const novaS = $('semNova').value, novoF = $('fechNovo').value;
        for (const p of S.eq.bh || []) {
          const d = { nome: p.nome, semanas: {}, meses: {} };
          $('conteudo').querySelectorAll(`input[data-c="${p.chave}"][data-s]`).forEach(i => { const k = i.dataset.s === 'novo' ? novaS : i.dataset.s; const v = lerHM(i.value); if (k && v != null) d.semanas[k] = v; });
          $('conteudo').querySelectorAll(`input[data-c="${p.chave}"][data-f]`).forEach(i => { const k = i.dataset.f === 'novo' ? novoF : i.dataset.f; const v = lerHM(i.value); if (k && v != null) d.meses[k] = v; });
          await Dados.salvarBH(p.chave, d);
        }
        S.cache = {}; $('bhMsg').textContent = 'Salvo.'; render();
      } catch (e) { $('bhMsg').textContent = e.message; }
    };
  };

  TELAS['admin.usuarios'] = async () => {
    const us = await Store.listarUsuarios();
    $('conteudo').innerHTML = painel('Acessos do time', `<p class="ajuda">Cada pessoa vê toda a Gestão Cliente e, na Gestão Time, só os próprios números (com a posição no ranking, sem os nomes das colegas). Defina uma senha inicial; a pessoa pode trocar pelo "Esqueci a senha".</p>
      ${tabela(['Pessoa', 'E-mail', 'Senha inicial', 'Situação', ''], S.eq.pessoas.map(p => { const u = us.find(x => x.chave === p.chave); return [bolinha(COR_PESSOA[p.chave]) + esc(p.nome), `<input id="ue_${p.chave}" type="email" value="${esc(u ? u.email : '')}" placeholder="e-mail">`, `<input id="us_${p.chave}" type="text" placeholder="mín. 6 caracteres">`, u ? (u.ativo ? 'Ativo' : 'Desativado') : 'Sem acesso', `<button class="btn" data-criar="${p.chave}">${u ? 'Atualizar' : 'Criar acesso'}</button>${u ? ` <button class="btn" data-ativo="${esc(u.email)}" data-v="${u.ativo ? 0 : 1}">${u.ativo ? 'Desativar' : 'Reativar'}</button>` : ''}`]; }), { texto: [1, 2, 3, 4] })}
      <p id="uMsg" class="msg"></p>`);
    $('conteudo').querySelectorAll('[data-criar]').forEach(b => b.onclick = async () => {
      const ch = b.dataset.criar, p = S.eq.pessoas.find(x => x.chave === ch);
      const email = $('ue_' + ch).value.trim().toLowerCase(), senha = $('us_' + ch).value;
      if (!email) return ($('uMsg').textContent = 'Informe o e-mail.');
      try {
        let txt = '';
        if (senha) { if (senha.length < 6) return ($('uMsg').textContent = 'A senha precisa ter 6 caracteres ou mais.'); const r = await Store.criarLogin(email, senha); txt = r.jaExistia ? 'O login já existia (senha mantida). ' : 'Login criado. '; }
        await Store.salvarUsuario(email, { perfil: 'time', chave: ch, nome: p.nome, ativo: true });
        $('uMsg').textContent = txt + 'Acesso de ' + p.nome + ' salvo.'; setTimeout(render, 900);
      } catch (e) { $('uMsg').textContent = 'Erro: ' + (e.message || e); }
    });
    $('conteudo').querySelectorAll('[data-ativo]').forEach(b => b.onclick = async () => { const u = us.find(x => x.email === b.dataset.ativo); await Store.salvarUsuario(u.email, Object.assign({}, u, { email: undefined, ativo: b.dataset.v === '1' })); render(); });
  };

  // =====================================================================
  // INICIALIZAÇÃO
  // =====================================================================
  async function recarregarIndice(silencioso) {
    S.idx = await Dados.indice();
    const at = Object.values(S.idx.atualizado || {}).sort().pop();
    $('atualizadoEm').textContent = at ? 'Atualizado em ' + new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Sem dados carregados';
    if (!silencioso) montarNav();
  }
  async function entrar(user) {
    const perfil = await Store.perfil(user.email);
    if (!perfil || !perfil.ativo) { $('lMsg').textContent = 'Seu e-mail não tem acesso ativo. Fale com a Hannah.'; await Store.logout(); return; }
    S.admin = perfil.perfil === 'admin'; S.chave = perfil.chave || null;
    S.eq = await Dados.equipe(); await recarregarIndice(true);
    if (!S.admin && !S.eq.pessoas.some(p => p.chave === S.chave)) S.eq.pessoas.push({ chave: S.chave, nome: perfil.nome || S.chave });
    $('uNome').textContent = S.admin ? (perfil.nome || user.email) : nomePessoa(S.chave);
    $('telaLogin').hidden = true; $('app').hidden = false; $('demoAviso').hidden = !Store.demo;
    S.aba = S.admin ? 'cliente' : 'time';
    render();
  }

  $('abas').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.aba = b.dataset.aba; render(); };
  $('subabas').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.sub[S.aba] = b.dataset.sub; render(); };
  $('selMes').onchange = e => { S.mes = e.target.value; render(); };
  $('btnSair').onclick = () => Store.logout();
  $('btnEsqueci').onclick = async () => { const em = $('lEmail').value; if (!em) return ($('lMsg').textContent = 'Digite seu e-mail.'); try { await Store.resetSenha(em); $('lMsg').textContent = 'Enviamos um e-mail para trocar a senha.'; } catch (e) { $('lMsg').textContent = 'Não foi possível enviar: ' + e.message; } };
  $('formLogin').onsubmit = async e => {
    e.preventDefault(); $('lMsg').textContent = '';
    try { const em = Store.demo ? 'demo-' + $('lDemo').value + '@demo' : $('lEmail').value; await Store.login(em, $('lSenha').value); }
    catch (err) { $('lMsg').textContent = 'E-mail ou senha inválidos.'; }
  };
  if (Store.demo) { $('lDemoWrap').hidden = false; $('lSenhaWrap').hidden = true; $('lEmail').required = false; $('lEmail').parentElement.hidden = true; }

  Store.onAuth(async u => {
    if (!u) { $('app').hidden = true; $('telaLogin').hidden = false; S.cache = {}; return; }
    // modo demonstração: ?carga=arquivo.json carrega números de teste na memória
    if (Store.demo && !S._cargaDemo) {
      S._cargaDemo = true; const url = new URLSearchParams(location.search).get('carga');
      if (url) { try { const J = await (await fetch(url)).json(); await Dados.cargaInicial(J); } catch (e) { console.warn('carga demo', e); } }
    }
    entrar(u);
  });
})();
