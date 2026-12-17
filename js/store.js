/* Camada de dados: Firebase (produção) ou memória (modo demonstração). Mesma interface para o site. */
(function () {
  'use strict';
  const CFG = window.APP_CONFIG;
  const DEMO = !CFG.firebase.apiKey || /^COLE/i.test(CFG.firebase.apiKey);
  const masters = CFG.masters.map(m => m.trim().toLowerCase());
  const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));

  // aplica "campos" (caminhos com ponto) de data sobre o documento atual, substituindo cada campo inteiro
  function aplicarCampos(atual, data, campos) {
    const out = clone(atual) || {};
    campos.forEach(c => {
      const ps = c.split('.'); let src = data, dst = out;
      for (let i = 0; i < ps.length - 1; i++) { src = src ? src[ps[i]] : undefined; dst = dst[ps[i]] || (dst[ps[i]] = {}); }
      const v = src ? src[ps[ps.length - 1]] : undefined;
      if (v === undefined) delete dst[ps[ps.length - 1]]; else dst[ps[ps.length - 1]] = clone(v);
    });
    return out;
  }

  function demoStore() {
    const mem = new Map(); const users = new Map();
    let cur = null, cb = () => {};
    return {
      demo: true,
      async get(col, id) { return clone(mem.get(col + '/' + id) || null); },
      async lista(col, prefixo) { const out = []; for (const [k, v] of mem) if (k.startsWith(col + '/' + (prefixo || ''))) out.push(Object.assign({ _id: k.slice(col.length + 1) }, clone(v))); return out; },
      async write(ops) { for (const o of ops) { const k = o.col + '/' + o.id; if (o.data === null) mem.delete(k); else mem.set(k, o.campos ? aplicarCampos(mem.get(k), o.data, o.campos) : clone(o.data)); } },
      onAuth(f) { cb = f; setTimeout(() => cb(cur), 0); },
      async login(email) { cur = { email: email.trim().toLowerCase() }; cb(cur); },
      async logout() { cur = null; cb(null); },
      async resetSenha() {},
      async perfil(email) {
        const m = /^demo-(\w+)@/.exec(email);
        if (m && m[1] !== 'admin') return { perfil: 'time', chave: m[1], ativo: true, nome: m[1] };
        return { perfil: 'admin', ativo: true, master: true, nome: 'Demonstração' };
      },
      async listarUsuarios() { return [...users.entries()].map(([email, u]) => Object.assign({ email }, u)); },
      async salvarUsuario(email, u) { users.set(email, u); },
      async removerUsuario(email) { users.delete(email); },
      async criarLogin() { return { jaExistia: false }; },
      _mem: mem
    };
  }

  function firebaseStore() {
    firebase.initializeApp(CFG.firebase);
    const auth = firebase.auth(), db = firebase.firestore();
    return {
      demo: false,
      async get(col, id) { try { const s = await db.collection(col).doc(id).get(); return s.exists ? s.data() : null; } catch (e) { if (e && e.code === 'permission-denied') return null; throw e; } },
      // lista documentos cujo id começa com o prefixo (só admin)
      async lista(col, prefixo) {
        let q = db.collection(col);
        if (prefixo) q = q.where(firebase.firestore.FieldPath.documentId(), '>=', prefixo).where(firebase.firestore.FieldPath.documentId(), '<', prefixo + '\uf8ff');
        const r = await q.get(); return r.docs.map(d => Object.assign({ _id: d.id }, d.data()));
      },
      // grava em lotes (limite do Firestore: 500 operações / 10 MB por lote)
      async write(ops) {
        let lote = [], tam = 0;
        const envia = async () => {
          if (!lote.length) return; const b = db.batch();
          lote.forEach(o => { const r = db.collection(o.col).doc(o.id); if (o.data === null) b.delete(r); else if (o.campos) b.set(r, o.data, { mergeFields: o.campos }); else b.set(r, o.data); });
          await b.commit(); lote = []; tam = 0;
        };
        for (const o of ops) { const t = o.data ? JSON.stringify(o.data).length : 100; if (lote.length >= 300 || tam + t > 3e6) await envia(); lote.push(o); tam += t; }
        await envia();
      },
      onAuth(f) { auth.onAuthStateChanged(u => f(u ? { email: (u.email || '').toLowerCase() } : null)); },
      async login(email, senha) { await auth.signInWithEmailAndPassword(email.trim(), senha); },
      async logout() { await auth.signOut(); },
      async resetSenha(email) { await auth.sendPasswordResetEmail(email.trim()); },
      async perfil(email) {
        let u = null;
        try { const s = await db.collection('usuarios').doc(email).get(); u = s.exists ? s.data() : null; } catch (e) { u = null; }
        if (masters.includes(email)) return Object.assign({ nome: '' }, u || {}, { perfil: 'admin', ativo: true, master: true });
        return u;
      },
      async listarUsuarios() { const q = await db.collection('usuarios').get(); return q.docs.map(d => Object.assign({ email: d.id }, d.data())); },
      async salvarUsuario(email, u) { await db.collection('usuarios').doc(email).set(u); },
      async removerUsuario(email) { await db.collection('usuarios').doc(email).delete(); },
      // cria o login sem derrubar a sessão do admin (segunda instância do app)
      async criarLogin(email, senha) {
        const sec = firebase.apps.find(a => a.name === 'cadastro') || firebase.initializeApp(CFG.firebase, 'cadastro');
        try { await sec.auth().createUserWithEmailAndPassword(email, senha); await sec.auth().signOut(); return { jaExistia: false }; }
        catch (e) { if (e && e.code === 'auth/email-already-in-use') return { jaExistia: true }; throw e; }
      }
    };
  }

  window.Store = DEMO ? demoStore() : firebaseStore();
  window.Store.masters = masters;
  window.Store.aplicarCampos = aplicarCampos;
})();
