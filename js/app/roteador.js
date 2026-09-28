/* ============================================================
   roteador.js — Roteamento por hash (#/tela/id)
   ============================================================ */

Object.assign(App, {
  /* ---------- roteamento ---------- */
  rota() {
    const h = (location.hash || '#/catalogo').replace(/^#\/?/, '');
    const partes = h.split('/').filter(Boolean);
    if (!partes.length) return { nome: 'catalogo', params: {} };
    if (partes[0] === 'admin') return { nome: 'admin_' + (partes[1] || 'dashboard'), params: { id: partes[2] } };
    return { nome: partes[0], params: { id: partes[1] } };
  },

  ir(hash) { location.hash = hash; }
});
