/* Motor de cálculo do Gestão Multiclientes.
 * Recebe as linhas das planilhas (já lidas) e devolve os números consolidados por mês:
 *   - cliente[mes][modulo]           → visão Gestão Cliente (sem nomes de pessoas)
 *   - pessoa[mes][chave][modulo]     → números de cada pessoa do time
 *   - pessoa[mes][chave].r           → métricas planas usadas no ranking anônimo
 * Funciona no navegador (window.Motor) e no Node (module.exports).
 */
(function (root) {
  'use strict';

  // ---------- utilitários ----------
  const semAcento = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const norm = s => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const slug = s => norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'vazio';
  const vazio = v => v == null || String(v).trim() === '' || String(v).trim() === '-';
  const H = 3600e3;

  // Converte texto de data em "hora local ingênua" (ms, como se fosse UTC). utc=true subtrai 3h (bases do Frota Legal vêm em UTC).
  function dt(v, utc) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds());
    if (typeof v === 'number') { if (v < 20000 || v > 80000) return null; let t = Math.round((v - 25569) * 86400) * 1000; if (utc) t -= 3 * H; return t; } // data serial do Excel
    const s = String(v).trim();
    let m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    let y, mo, d, h = 0, mi = 0, se = 0;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0); }
    else {
      m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = +m[3]; h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0);
    }
    if (y < 2000 || y > 2100) return null;
    let t = Date.UTC(y, mo - 1, d, h, mi, se);
    if (utc) t -= 3 * H;
    return t;
  }
  const mesDe = t => { const d = new Date(t); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };
  const diaDe = t => new Date(t).toISOString().slice(0, 10);
  const segundos = s => { if (typeof s === 'number') return s >= 0 && s < 30 ? Math.round(s * 86400) : null; const m = String(s || '').match(/(\d+):(\d{2}):(\d{2})/); return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : null; };

  // Horas úteis entre a e b (seg–sex, expediente, sem feriados nacionais)
  function horasUteis(a, b, cfg) {
    if (a == null || b == null || b <= a) return 0;
    const fer = cfg._fer || (cfg._fer = new Set(cfg.feriados));
    const ini = cfg.expediente.inicio, fim = cfg.expediente.fim;
    let total = 0;
    let dia = Date.UTC(new Date(a).getUTCFullYear(), new Date(a).getUTCMonth(), new Date(a).getUTCDate());
    for (let n = 0; dia <= b && n < 4000; dia += 24 * H, n++) {
      const wd = new Date(dia).getUTCDay();
      if (wd === 0 || wd === 6 || fer.has(diaDe(dia))) continue;
      const s = Math.max(a, dia + ini * H), e = Math.min(b, dia + fim * H);
      if (e > s) total += e - s;
    }
    return Math.round(total / H * 10) / 10;
  }

  // Helpers de agregação
  const obj = (o, k) => (o[k] || (o[k] = {}));
  const arr = (o, k, n) => (o[k] || (o[k] = new Array(n).fill(0)));
  const inc = (o, k, n) => { o[k] = (o[k] || 0) + (n == null ? 1 : n); };
  const topPares = (m, lim) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, lim || 999).map(([k, n]) => ({ k, n }));

  // ---------- detecção do tipo de base ----------
  const ASSINATURAS = [
    ['octadesk', ['status conversa', 'responsavel da conversa']],
    ['auditoria', ['tipo inspecao', 'responsavel pela aprovacao', 'responsavel', 'situacao de validacao']],
    ['docCond', ['condutorid', 'validador', 'nomedocumento']],
    ['docVeic', ['equipamentoid', 'validador', 'nomedocumento']],
    ['docTransp', ['transportadorid', 'nomedocumento']],
    ['insp', ['tipoinspecao', 'equipamentoidentificador', 'respaprovacao']],
    ['ocorr', ['tipoocorrencia', 'gruponome', 'condutorid']],
    ['cadEquip', ['identificador', 'tipoequipamento', 'situacao', 'cliente']],
    ['cadCond', ['situacao', 'cliente', 'datacadastro', 'cpf']]
  ];
  // linhas: array de arrays (primeira dimensão = linhas da planilha)
  function detectar(linhas) {
    for (let i = 0; i < Math.min(linhas.length, 15); i++) {
      const cab = (linhas[i] || []).map(norm);
      for (const [tipo, cols] of ASSINATURAS) if (cols.every(c => cab.includes(c))) return { tipo, linhaCab: i };
    }
    return null;
  }
  function paraObjetos(linhas, linhaCab) {
    const cab = linhas[linhaCab].map(c => norm(c));
    const out = [];
    for (let i = linhaCab + 1; i < linhas.length; i++) {
      const l = linhas[i]; if (!l || !l.length) continue;
      if (norm(l[0]) === cab[0] && norm(l[1]) === cab[1]) continue; // cabeçalho repetido
      const o = {}; let algum = false;
      for (let j = 0; j < cab.length; j++) { const v = l[j]; o[cab[j]] = v; if (v != null && v !== '') algum = true; }
      if (algum) out.push(o);
    }
    return out;
  }

  // ---------- motor ----------
  function criar(cfg, equipe, opts) {
    opts = opts || {};
    const CLI = cfg.clientes;
    const mesIni = cfg.mesInicial;
    const mesFim = opts.mesFim; // último mês incluído (ex.: "2026-11")
    const noPeriodo = m => m && m >= mesIni && (!mesFim || m <= mesFim);
    const porId = new Map(), porNome = new Map();
    equipe.forEach(p => { (p.ids || []).forEach(id => porId.set(String(id), p.chave)); (p.nomes || []).concat([p.nome]).forEach(n => porNome.set(norm(n), p.chave)); });
    const quem = (id, nome) => porId.get(String(id || '')) || porNome.get(norm(nome)) || null;
    const depara = {}; Object.entries(cfg.deparaDocumentos || {}).forEach(([k, v]) => depara[norm(k)] = v);
    const nomeDoc = s => depara[norm(s)] || String(s).trim();
    const grupoInsp = s => { const n = norm(s); for (const [ini, g] of cfg.grupoInspecao || []) if (n.startsWith(ini)) return g; return String(s).trim(); };

    const R = { cliente: {}, pessoa: {}, meses: new Set(), log: [] };
    const C = (mes, mod) => { R.meses.add(mes); return obj(obj(R.cliente, mes), mod); };
    const P = (mes, chave, mod) => { R.meses.add(mes); return obj(obj(obj(R.pessoa, mes), chave), mod); };
    const rank = (mes, chave, mod, k, n) => { const r = obj(obj(obj(obj(R.pessoa, mes), chave), 'r'), mod); inc(r, k, n); };
    const rankCT = (mes, chave, mod, pre, cli, tipo, n) => {
      [['all', 'all'], [cli, 'all'], ['all', tipo], [cli, tipo]].forEach(([a, b]) => rank(mes, chave, mod, pre + '__' + a + '__' + b, n));
    };

    // Documentos de condutor e veículo
    function documentos(linhas, mod, pre) {
      let usados = 0;
      for (const l of linhas) {
        const cli = l.cliente; if (!CLI[cli]) continue;
        const nome = l.nomedocumento || l.sigla || l.sigladocumento || l.codigo || 'Sem nome';
        if (/^teste\b/i.test(String(nome).trim())) continue;
        const tipo = nomeDoc(nome), ts = slug(tipo);
        const tCad = dt(l.datacadastro, true), tOp = dt(l.dataoperacao, true);
        const sit = String(l.validacaosituacao == null ? '' : l.validacaosituacao).trim();
        // cadastrados no mês e sem validação ativa (oportunidade)
        if (tCad != null && noPeriodo(mesDe(tCad))) {
          const c = C(mesDe(tCad), mod); obj(c, 'tipos')[ts] = tipo;
          const a = arr(obj(obj(c, 'cad'), cli), ts, 2); a[0]++;
          if (sit === '0' || sit === '') a[1]++;
          usados++;
        }
        // validados = passaram pela análise de alguém (aprovado ou reprovado)
        if ((sit === '2' || sit === '3') && tOp != null && noPeriodo(mesDe(tOp))) {
          const mes = mesDe(tOp), rp = sit === '3';
          const ch = quem(l.validadorid, l.validador);
          const c = C(mes, mod); obj(c, 'tipos')[ts] = tipo;
          const v = arr(obj(obj(c, 'val'), cli), ts, 4); v[(ch ? 0 : 2) + (rp ? 1 : 0)]++;
          const h = horasUteis(tCad, tOp, cfg);
          const sl = obj(obj(c, 'sla'), cli); (sl[ch ? 'time' : 'outros'] || (sl[ch ? 'time' : 'outros'] = [])).push(h);
          if (ch) {
            const p = P(mes, ch, mod); obj(p, 'tipos')[ts] = tipo;
            arr(obj(obj(p, 'val'), cli), ts, 2)[rp ? 1 : 0]++;
            (p.sla || (p.sla = [])).push(h);
            if (rp) { const mt = String(l.validacaomotivo || 'Sem motivo').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 160); inc(obj(p, '_mot'), mt); }
            rankCT(mes, ch, mod, pre, cli, ts, 1);
          }
          usados++;
        }
      }
      R.log.push({ base: mod, linhas: linhas.length, usadas: usados });
    }

    function transportador(linhas) {
      let usados = 0;
      for (const l of linhas) {
        const cli = l.cliente; if (!CLI[cli]) continue;
        const t = dt(l.datacadastro, true); if (t == null || !noPeriodo(mesDe(t))) continue;
        const mes = mesDe(t), tipo = nomeDoc(l.nomedocumento || l.sigladocumento || 'Sem nome'), ts = slug(tipo);
        const ch = quem(l.repcadastroid, l.respcadastro);
        const c = C(mes, 'docTransp'); obj(c, 'tipos')[ts] = tipo;
        arr(obj(obj(c, 'cad'), cli), ts, 2)[ch ? 0 : 1]++;
        if (ch) { const p = P(mes, ch, 'docTransp'); obj(p, 'tipos')[ts] = tipo; inc(obj(obj(p, 'cad'), cli), ts); rankCT(mes, ch, 'docTransp', 'tc', cli, ts, 1); }
        usados++;
      }
      R.log.push({ base: 'docTransp', linhas: linhas.length, usadas: usados });
    }

    function inspecoes(linhas) {
      let usados = 0; const semVal = cfg.clienteSemValidacaoInspecao;
      for (const l of linhas) {
        const cli = l.cliente; if (!CLI[cli]) continue;
        const tipo = grupoInsp(l.tipoinspecao || 'Sem tipo'), ts = slug(tipo);
        const tCad = dt(l.datacadastro, true);
        if (tCad != null && noPeriodo(mesDe(tCad))) {
          const c = C(mesDe(tCad), 'insp'); obj(c, 'tipos')[ts] = tipo; inc(obj(obj(c, 'feitas'), cli), ts); usados++;
        }
        const sit = String(l.situacaovalidacao == null ? '' : l.situacaovalidacao).trim();
        const tVal = dt(l.datavalidacao, true);
        if (cli !== semVal && (sit === '2' || sit === '3') && tVal != null && noPeriodo(mesDe(tVal))) {
          const mes = mesDe(tVal), rp = sit === '3', ch = quem(null, l.respaprovacao);
          const c = C(mes, 'insp'); obj(c, 'tipos')[ts] = tipo;
          arr(obj(obj(c, 'val'), cli), ts, 4)[(ch ? 0 : 2) + (rp ? 1 : 0)]++;
          if (rp) inc(obj(obj(c, '_mot'), cli), String(l.observacaovalidacao || 'Sem motivo').replace(/\s+/g, ' ').trim().slice(0, 160));
          if (ch) { const p = P(mes, ch, 'insp'); obj(p, 'tipos')[ts] = tipo; arr(obj(obj(p, 'val'), cli), ts, 2)[rp ? 1 : 0]++; rankCT(mes, ch, 'insp', 'iv', cli, ts, 1); }
        }
      }
      R.log.push({ base: 'insp', linhas: linhas.length, usadas: usados });
    }

    // Auditoria presencial (Exportação Inspeções): só o inspetor configurado
    function auditoria(linhas) {
      let usados = 0;
      const insp = norm(opts.inspetorAuditoria || 'miguel de sousa cardoso');
      for (const l of linhas) {
        if (norm(l['responsavel']) !== insp) continue;
        const t = dt(l['data de cadastro'], false); if (t == null || !noPeriodo(mesDe(t))) continue;
        const mes = mesDe(t), s = norm(l['situacao de validacao']);
        const i = s.startsWith('aprov') ? 0 : s.startsWith('reprov') ? 1 : 2;
        const c = C(mes, 'aud'); c.inspetor = String(l['responsavel']).trim();
        arr(obj(c, 'dias'), diaDe(t), 3)[i]++;
        arr(obj(c, 'tipoEq'), slug(l['tipo equipamento'] || 'Sem tipo'), 3)[i]++; obj(c, 'tipoEqN')[slug(l['tipo equipamento'] || 'Sem tipo')] = String(l['tipo equipamento'] || 'Sem tipo').trim();
        String(l['unidades'] || 'Sem transportadora').split(',').map(x => x.trim()).filter(Boolean).forEach(u => { arr(obj(c, 'transp'), slug(u), 3)[i]++; obj(c, 'transpN')[slug(u)] = u; });
        if (/^asdfg$/i.test(String(l['identificador'] || '').trim())) inc(c, 'semCadastro');
        usados++;
      }
      R.log.push({ base: 'auditoria', linhas: linhas.length, usadas: usados });
    }

    function ocorrencias(linhas) {
      let usados = 0;
      const ocData = v => { // datas à meia-noite já são locais; demais em UTC
        const s = String(v || ''); const t = dt(s, false); if (t == null) return null;
        return /\s00:00:00/.test(s) || !/\d{1,2}:\d{2}/.test(s) ? t : t - 3 * H;
      };
      for (const l of linhas) {
        const cli = l.cliente; if (!CLI[cli]) continue;
        const t = ocData(l.data);
        if (t != null && noPeriodo(mesDe(t))) {
          const c = C(mesDe(t), 'ocorr');
          const pc = arr(obj(c, 'total'), cli, 2); pc[0]++; if (String(l.expurgada).toLowerCase() === 'true') pc[1]++;
          const tp = String(l.tipoocorrencia || 'Sem tipo').replace(/\s+/g, ' ').trim().toUpperCase();
          const gr = String(l.gruponome || 'Sem grupo').replace(/\s+/g, ' ').trim().toUpperCase();
          const val = String(l.expurgada).toLowerCase() === 'true' ? 0 : 1;
          const at = arr(obj(obj(c, '_tipos'), cli), tp, 2); at[0]++; at[1] += val;
          const ag = arr(obj(obj(c, '_grupos'), cli), gr, 2); ag[0]++; ag[1] += val;
          usados++;
        }
        const tc = dt(l.datacadastro, true), ch = quem(l.repcadastroid, l.respcadastro);
        if (ch && tc != null && noPeriodo(mesDe(tc))) { inc(P(mesDe(tc), ch, 'ocorr'), 'cad'); rank(mesDe(tc), ch, 'ocorr', 'oc', 1); }
        const te = dt(l.dataexpurgo, true), che = quem(l.repexpurgoid, l.respexpurgo);
        if (che && te != null && noPeriodo(mesDe(te))) inc(P(mesDe(te), che, 'ocorr'), 'exp');
      }
      R.log.push({ base: 'ocorr', linhas: linhas.length, usadas: usados });
    }

    function octadesk(linhas) {
      let usados = 0;
      const tagCli = Object.entries(cfg.tagsCliente || {}).map(([k, v]) => [norm(k), v]);
      const acha = txt => { const n = norm(txt); for (const [k, v] of tagCli) if (n.includes(k)) return v; return null; };
      const vistos = R._octaIds || (R._octaIds = new Set()); let ignorados = 0;
      for (const l of linhas) {
        const t = dt(l['data e hora de entrada'], false); if (t == null || !noPeriodo(mesDe(t))) continue;
        const id = [l['id'], l['data e hora de entrada'], l['responsavel da conversa'], l['e-mail do solicitante'], l['nome do solicitante']].join('|'); if (vistos.has(id)) continue; vistos.add(id); // mesma conversa repetida em outra aba
        // cliente: grupo responsável (exports antigos) ou tag; grupo de cliente fora da lista (ex.: MELI) é ignorado
        const grupo = norm(l['grupo responsavel da conversa']);
        let cli = null;
        if (grupo && !grupo.includes('frota legal') && grupo !== '-') { /* grupo genérico (Frota Legal / Multiclientes) = cliente pela tag */ cli = acha(grupo); if (!cli) { ignorados++; continue; } }
        if (!cli) cli = acha(l['tags']);
        const mes = mesDe(t), c = C(mes, 'octa');
        const st = norm(l['status conversa']); const perdida = st.startsWith('perd') || st.includes('nao atend') || st.includes('abandon');
        inc(c, 'total'); inc(c, perdida ? 'perdidas' : 'realizadas');
        inc(obj(c, 'cliente'), cli || 'nao_identificado');
        let canal = String(l['canal de origem'] || '').trim();
        if (!canal || canal === '-') { const o = String(l['origem da conversa'] || ''); canal = /^https?:/i.test(o) ? 'Widget' : /^\+?\d{8,}/.test(o) ? 'WhatsApp Oficial' : 'Outro'; }
        const cs = slug(canal);
        inc(obj(c, 'canal'), cs); obj(c, 'canalN')[cs] = /widget/i.test(canal) ? 'Chat (site)' : canal;
        const d = new Date(t), hr = d.getUTCHours(), wd = d.getUTCDay();
        arr(c, 'hora', 24)[hr]++; arr(c, 'heat', 168)[wd * 24 + hr]++;
        if (perdida) { usados++; continue; }
        const sat = String(l['pesquisa de satisfacao'] || 'Não respondeu').trim(); const ss = slug(sat);
        inc(obj(c, 'satisf'), ss); obj(c, 'satisfN')[ss] = sat;
        const ta = segundos(l['tempo com o agente']); if (ta != null) { inc(c, 'tmaSoma', ta); inc(c, 'tmaN'); }
        const ch = quem(null, l['responsavel da conversa']);
        if (ch) {
          const p = P(mes, ch, 'octa'); inc(p, 'realizadas'); inc(obj(p, 'satisf'), ss); obj(p, 'satisfN')[ss] = sat;
          if (ta != null) { inc(p, 'tmaSoma', ta); inc(p, 'tmaN'); }
          const com = l['comentario da pesquisa'];
          if (!vazio(com)) (p.comentarios || (p.comentarios = [])).push({ d: diaDe(t), s: sat, c: String(com).trim().slice(0, 500) });
          rank(mes, ch, 'octa', 'chats', 1); if (/^satisfeit/i.test(sat)) rank(mes, ch, 'octa', 'satisf', 1);
        } else inc(c, 'realizadasOutros');
        usados++;
      }
      R.log.push({ base: 'octadesk', linhas: linhas.length, usadas: usados, ignoradas: ignorados });
    }

    // Cadastro de equipamentos/condutores: foto do fechamento de um mês (opts.mesFechamento)
    function cadastro(linhas, mod) {
      const mes = opts.mesFechamento; if (!mes) { R.log.push({ base: mod, erro: 'Informe o mês de fechamento' }); return; }
      const c = C(mes, 'cad'); const m = obj(c, mod); const snap = {}; let usados = 0;
      for (const l of linhas) {
        const cli = l.cliente; if (!CLI[cli]) continue;
        const sit = String(l.situacao).trim(); const x = arr(m, cli, 3); // [ativos, inativos, novos no mês]
        if (sit === '1') { x[0]++; (snap[cli] || (snap[cli] = [])).push(String(l.id)); } else x[1]++;
        const t = dt(l.datacadastro, true); if (t != null && mesDe(t) === mes) x[2]++;
        usados++;
      }
      R.snap = R.snap || {}; R.snap[mod] = { mes, ativos: snap };
      R.log.push({ base: mod, linhas: linhas.length, usadas: usados, mes });
    }

    function processar(tipo, linhas) {
      if (tipo === 'docCond') return documentos(linhas, 'docCond', 'cv');
      if (tipo === 'docVeic') return documentos(linhas, 'docVeic', 'vv');
      if (tipo === 'docTransp') return transportador(linhas);
      if (tipo === 'insp') return inspecoes(linhas);
      if (tipo === 'auditoria') return auditoria(linhas);
      if (tipo === 'ocorr') return ocorrencias(linhas);
      if (tipo === 'octadesk') return octadesk(linhas);
      if (tipo === 'cadEquip') return cadastro(linhas, 'equip');
      if (tipo === 'cadCond') return cadastro(linhas, 'cond');
    }

    // Converte os mapas temporários (_mot, _tipos, _grupos) em listas {k, n} aceitas pelo Firestore
    function finalizar() {
      for (const mes of Object.keys(R.cliente)) {
        const cm = R.cliente[mes];
        if (cm.insp && cm.insp._mot) { cm.insp.motivos = {}; for (const [cli, m] of Object.entries(cm.insp._mot)) cm.insp.motivos[cli] = topPares(m, 30); delete cm.insp._mot; }
        if (cm.ocorr) {
          for (const [src, dst] of [['_tipos', 'tipos'], ['_grupos', 'grupos']]) { cm.ocorr[dst] = {}; for (const [cli, m] of Object.entries(cm.ocorr[src] || {})) cm.ocorr[dst][cli] = Object.entries(m).sort((a, b) => b[1][0] - a[1][0]).slice(0, 60).map(([k, x]) => ({ k, n: x[0], v: x[1] })); delete cm.ocorr[src]; }
        }
      }
      for (const mes of Object.keys(R.pessoa)) for (const ch of Object.keys(R.pessoa[mes])) {
        const p = R.pessoa[mes][ch];
        ['docCond', 'docVeic'].forEach(md => { if (p[md] && p[md]._mot) { p[md].motivos = topPares(p[md]._mot, 30); delete p[md]._mot; } });
      }
      delete R._octaIds;
      R.meses = [...R.meses].sort();
      return R;
    }

    return { processar, finalizar, R };
  }

  // Ranking anônimo: para cada métrica, os valores do time em ordem decrescente (sem nomes)
  function achatar(p) {
    const f = {}; Object.values((p && p.r) || {}).forEach(m => Object.entries(m || {}).forEach(([k, n]) => f[k] = (f[k] || 0) + n));
    f.docs = (f.cv__all__all || 0) + (f.vv__all__all || 0);
    return f;
  }
  function ranking(pessoas, chaves) {
    const fl = {}; chaves.forEach(c => fl[c] = achatar(pessoas[c]));
    const ks = new Set(); chaves.forEach(c => Object.keys(fl[c]).forEach(k => ks.add(k)));
    const out = {};
    ks.forEach(k => { const v = chaves.map(c => fl[c][k] || 0); if (v.some(x => x)) out[k] = v.sort((a, b) => b - a); });
    return out;
  }

  const api = { detectar, paraObjetos, criar, ranking, achatar, dt, horasUteis, norm, slug, mesDe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Motor = api;
})(typeof window !== 'undefined' ? window : this);
