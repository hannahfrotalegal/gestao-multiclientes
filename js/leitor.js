/* Web Worker: lê as planilhas e calcula os números fora da tela (não trava o site com arquivos grandes). */
/* global XLSX, Motor */
importScripts('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
importScripts('motor.js');

self.onmessage = async (ev) => {
  const { arquivos, cfg, equipe, opts } = ev.data;
  try {
    const motor = Motor.criar(cfg, equipe, opts);
    const lidos = [];
    for (const a of arquivos) {
      self.postMessage({ progresso: 'Lendo ' + a.nome + '…' });
      const wb = XLSX.read(a.buffer, { type: 'array', dense: true });
      for (const aba of wb.SheetNames) {
        const linhas = XLSX.utils.sheet_to_json(wb.Sheets[aba], { header: 1, raw: true, defval: null });
        const nome = wb.SheetNames.length > 1 ? a.nome + ' · ' + aba : a.nome;
        const d = Motor.detectar(linhas);
        if (!d) { lidos.push({ nome, tipo: null, linhas: linhas.length }); continue; }
        self.postMessage({ progresso: 'Calculando ' + nome + '…' });
        motor.processar(d.tipo, Motor.paraObjetos(linhas, d.linhaCab));
        lidos.push({ nome, tipo: d.tipo, linhas: linhas.length - d.linhaCab - 1 });
      }
    }
    const R = motor.finalizar();
    self.postMessage({ ok: true, R, lidos });
  } catch (e) {
    self.postMessage({ ok: false, erro: String(e && e.message || e) });
  }
};
