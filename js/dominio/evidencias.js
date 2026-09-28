/* ============================================================
   evidencias.js — US23 — fotos (evidências) dos eventos.
   ============================================================ */
(function (DB) {
  const { iso, log, save, state, uid } = DB;

  function salvarEvidencia(dados) {
    const e = Object.assign({ id: uid('EV'), criadaEm: iso(new Date()) }, dados);
    state().evidencias.push(e); save(); log('Evidência anexada: ' + e.nome); return e;
  }
  function removerEvidencia(id) {
    state().evidencias = state().evidencias.filter(e => e.id !== id); save();
  }

  Object.assign(DB, {
    salvarEvidencia, removerEvidencia
  });
})(DB);
