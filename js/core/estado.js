/* ============================================================
   estado.js — Estado único da aplicação e persistência (hoje: localStorage).
   É o ponto que muda quando o back-end entrar (ver docs/arquitetura.md).
   ============================================================ */
(function (DB) {
  const { iso, uid } = DB;

  const KEY = 'sge_fci_v2';
  let S = null;

  /* ============================================================
     Persistência
     ============================================================ */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { S = JSON.parse(raw); if (S && S.versao === 7) return S; }
    } catch (e) { /* storage indisponível — segue em memória */ }
    S = DB.seed(); save(); return S;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignora quota */ }
  }
  function reset() { S = DB.seed(); save(); return S; }
  function state() { return S || load(); }

  function log(acao, usuarioId) {
    state().log.unshift({ id: uid('LG'), quando: iso(new Date()), usuarioId: usuarioId || S.sessaoId, acao });
    S.log = S.log.slice(0, 200); save();
  }

  Object.assign(DB, {
    load, save, reset, state, log
  });
})(DB);
