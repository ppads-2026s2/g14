/* ============================================================
   util.js — Utilitários puros: ids, datas ISO, códigos e normalização de texto.
   ============================================================ */
(function (DB) {

  /* ---------- utilidades ---------- */
  const uid = (p) => p + '-' + crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
  const iso = (d) => new Date(d).toISOString().slice(0, 16);
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function codigoCheckin() {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 8; i++) s += c[Math.floor(Math.random() * c.length)];
    return 'FCI-' + s.slice(0, 4) + '-' + s.slice(4);
  }
  function codigoCertificado() {
    const c = '0123456789ABCDEF';
    let s = '';
    for (let i = 0; i < 12; i++) s += c[Math.floor(Math.random() * c.length)];
    return 'CERT-2026-' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8);
  }
  function uidCracha() {
    const c = '0123456789ABCDEF';
    let s = '04';
    for (let i = 0; i < 6; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }


  /* ============================================================
     Avisos de agendamento — o que NÃO impede salvar, mas precisa
     de confirmação humana (duplicidade, choque de programação…).
     Diferente de validarAgendamento(), que devolve impedimentos.
     ============================================================ */

  /** Normaliza texto para comparação: sem acento, sem pontuação, minúsculo. */
  function textoChave(s) {
    return String(s === null || s === undefined ? '' : s).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* Link de acesso: o campo aceita endereço web ou o nome da plataforma ("Teams").
     Só endereço http(s) vira link clicável; esquemas que executam código não são aceitos. */
  const linkWeb = url => /^https?:\/\//i.test(String(url === null || url === undefined ? '' : url).trim());
  const linkPerigoso = url => /^\s*(javascript|data|vbscript|file)\s*:/i.test(String(url === null || url === undefined ? '' : url));

  Object.assign(DB, {
    linkWeb, linkPerigoso,
    uid, iso, clone, codigoCheckin, codigoCertificado, uidCracha, textoChave
  });
})(DB);
