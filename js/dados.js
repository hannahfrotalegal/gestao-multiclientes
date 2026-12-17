/* Gravação e leitura dos números: publicação das bases, rankings anônimos, carga inicial, soma de meses. */
(function () {
  'use strict';
  const CFG = window.APP_CONFIG;
  const MODS_PESSOA = ['docCond', 'docVeic', 'docTransp', 'insp', 'octa', 'ocorr'];
  const anoDe = m => m.slice(0, 4);

  // ---------- soma de documentos (para "Acumulado do ano") ----------
  const CONCAT = new Set(['sla', 'time', 'outros', 'comentarios']);
  function somar(a, b, chave) {
    if (b == null) return a; if (a == null) return JSON.parse(JSON.stringify(b));
    if (typeof a === 'number' && typeof b === 'number') return a + b;
    if (Array.isArray(a) && Array.isArray(b)) {
      if (CONCAT.has(chave)) return a.concat(b);
      if (a.length && typeof a[0] === 'object') { // listas {k, n, v}
        const m = new Map(a.map(x => [x.k, Object.assign({}, x)]));
        b.forEach(x => { const y = m.get(x.k); if (y) { y.n += x.n; if (x.v != null) y.v = (y.v || 0) + x.v; } else m.set(x.k, Object.assign({}, x)); });
        return [...m.values()].sort((p, q) => q.n - p.n);
      }
      if (b.length && typeof b[0] === 'object' && !a.length) return b.slice();
      const n = Math.max(a.length, b.length); const o = []; for (let i = 0; i < n; i++) o.push((a[i] || 0) + (b[i] || 0)); return o;
    }
    if (typeof a === 'object' && typeof b === 'object') {
      const o = Object.assign({}, a); Object.keys(b).forEach(k => { o[k] = somar(a[k], b[k], k); }); return o;
    }
    return b;
  }

  async function indice() { return (await Store.get('config', 'indice')) || { meses: [], fechados: [], atualizado: {} }; }
  async function equipe() { return (await Store.get('config', 'equipe')) || { pessoas: [], bh: [] }; }

  // ---------- rankings anônimos ----------
  async function refazerRankings(meses, eq) {
    eq = eq || await equipe(); const chaves = eq.pessoas.map(p => p.chave);
    const ops = [];
    for (const mes of meses) {
      const ps = {}; for (const c of chaves) ps[c] = await Store.get('time', c + '__' + mes);
      ops.push({ col: 'ranking', id: mes, data: { mes, r: Motor.ranking(ps, chaves) } });
    }
    // acumulado de cada ano envolvido
    const idx = await indice();
    const anos = [...new Set(meses.map(anoDe))];
    for (const ano of anos) {
      const ps = {};
      for (const c of chaves) {
        let soma = null;
        for (const m of idx.meses.concat(meses).filter((x, i, a) => a.indexOf(x) === i && anoDe(x) === ano)) {
          const d = await Store.get('time', c + '__' + m); if (d) soma = somar(soma, { r: d.r || {} });
        }
        ps[c] = soma;
      }
      ops.push({ col: 'ranking', id: 'ano-' + ano, data: { mes: 'ano-' + ano, r: Motor.ranking(ps, chaves) } });
    }
    await Store.write(ops);
  }

  // ---------- publicação do resultado do motor ----------
  async function publicar(R, aviso) {
    aviso = aviso || (() => {});
    const idx = await indice(); const eq = await equipe();
    const fechados = new Set(idx.fechados || []);
    const ops = [], afetados = [], pulados = [];
    for (const mes of R.meses) {
      if (fechados.has(mes)) { pulados.push(mes); continue; }
      const cm = R.cliente[mes] || {};
      const mods = Object.keys(cm).filter(m => m !== 'cad');
      if (!mods.length && !cm.cad) continue;
      afetados.push(mes);
      const dc = Object.assign({ mes }, cm), campos = ['mes'].concat(mods);
      if (cm.cad) Object.keys(cm.cad).forEach(k => campos.push('cad.' + k));
      ops.push({ col: 'cliente', id: mes, data: dc, campos });
      const pm = mods.filter(m => MODS_PESSOA.includes(m));
      if (!pm.length) continue;
      for (const p of eq.pessoas) {
        const pd = ((R.pessoa[mes] || {})[p.chave]) || {};
        const data = { chave: p.chave, mes, r: {} }, cps = ['chave', 'mes'];
        pm.forEach(m => { data[m] = pd[m] || {}; data.r[m] = (pd.r || {})[m] || {}; cps.push(m, 'r.' + m); });
        ops.push({ col: 'time', id: p.chave + '__' + mes, data, campos: cps });
      }
    }
    aviso('Gravando ' + ops.length + ' documentos…');
    await Store.write(ops);
    // fotos de fechamento dos cadastros (para contar inativações no mês seguinte)
    if (R.snap) {
      const so = [];
      Object.entries(R.snap).forEach(([mod, s]) => Object.entries(s.ativos).forEach(([cli, ids]) => so.push({ col: 'privado', id: 'snap__' + mod + '__' + s.mes + '__' + cli, data: { ids } })));
      await Store.write(so);
      await calcularInativacoes(R.snap);
    }
    if (afetados.length) { aviso('Atualizando rankings…'); await refazerRankings(afetados, eq); }
    const novo = Object.assign({}, idx);
    novo.meses = [...new Set((idx.meses || []).concat(afetados))].sort();
    novo.atualizado = Object.assign({}, idx.atualizado || {});
    const agora = new Date().toISOString();
    (R.log || []).forEach(l => { if (l.base) novo.atualizado[l.base] = agora; });
    await Store.write([{ col: 'config', id: 'indice', data: novo }]);
    return { afetados, pulados };
  }

  // inativações = ativos no fechamento anterior que não estão ativos no fechamento atual
  async function calcularInativacoes(snap) {
    const ops = [];
    for (const [mod, s] of Object.entries(snap)) {
      const [y, m] = s.mes.split('-').map(Number); const ant = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
      const inat = {};
      for (const cli of Object.keys(CFG.clientes)) {
        const prev = await Store.get('privado', 'snap__' + mod + '__' + ant + '__' + cli);
        if (!prev) continue;
        const atuais = new Set(s.ativos[cli] || []);
        inat[cli] = prev.ids.filter(id => !atuais.has(id)).length;
      }
      const d = { cad: {} }; d.cad[mod + 'Inat'] = inat;
      ops.push({ col: 'cliente', id: s.mes, data: d, campos: ['cad.' + mod + 'Inat'] });
    }
    await Store.write(ops);
  }

  // ---------- e-mails, banco de horas, meses ----------
  async function salvarEmails(mes, valores) { // valores: {chave: n}
    const eq = await equipe(); const ops = [];
    eq.pessoas.forEach(p => {
      const n = Number(valores[p.chave] || 0);
      ops.push({ col: 'time', id: p.chave + '__' + mes, data: { chave: p.chave, mes, emails: n, r: { emails: { emails: n } } }, campos: ['chave', 'mes', 'emails', 'r.emails'] });
    });
    await Store.write(ops);
    const idx = await indice();
    if (!(idx.meses || []).includes(mes)) { idx.meses = (idx.meses || []).concat([mes]).sort(); await Store.write([{ col: 'config', id: 'indice', data: idx }]); }
    await refazerRankings([mes], eq);
  }
  async function salvarBH(chave, doc) { await Store.write([{ col: 'bh', id: chave, data: Object.assign({ chave }, doc) }]); }
  async function alternarFechado(mes, fechar) {
    const idx = await indice(); const f = new Set(idx.fechados || []);
    if (fechar) f.add(mes); else f.delete(mes);
    idx.fechados = [...f].sort(); await Store.write([{ col: 'config', id: 'indice', data: idx }]);
    return idx;
  }

  // ---------- carga inicial (arquivo .json gerado pelo Claude) ----------
  async function cargaInicial(J, aviso) {
    aviso = aviso || (() => {});
    if (!J || J.tipo !== 'carga-gestao-multiclientes') throw new Error('Arquivo de carga inválido.');
    if (J.equipe) await Store.write([{ col: 'config', id: 'equipe', data: J.equipe }]);
    if (J.bh) await Store.write(Object.entries(J.bh).map(([c, d]) => ({ col: 'bh', id: c, data: Object.assign({ chave: c }, d) })));
    let res = { afetados: [], pulados: [] };
    if (J.resultado) res = await publicar(J.resultado, aviso);
    if (J.emails) for (const [mes, v] of Object.entries(J.emails)) { aviso('E-mails de ' + mes + '…'); await salvarEmails(mes, v); }
    return res;
  }

  window.Dados = { somar, indice, equipe, publicar, refazerRankings, salvarEmails, salvarBH, alternarFechado, cargaInicial, MODS_PESSOA };
})();
