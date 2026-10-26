/* ============================================================
   ajudantes.js — Funções de apresentação usadas por várias telas (escape, cards, fotos, CSV)
   ============================================================ */
const E = UI.esc;

function sombra(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - 45), g = Math.max(0, ((n >> 8) & 255) - 35), b = Math.max(0, (n & 255) - 25);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function debounce(fn, ms) { let t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }

/* Cancelamento no banco; uma falha de rede vira mensagem para a tela, não exceção solta. */
async function cancelarSeguro(insId, porQuem) {
  try { return await DB.cancelarRemoto(insId, porQuem); }
  catch (e) { return { ok: false, msg: 'Não foi possível cancelar agora: ' + (e && e.message || e) }; }
}

function stat(lb, vl, hint) {
  return '<div class="stat"><div class="lb">' + E(lb) + '</div><div class="vl">' + vl + '</div>' +
    (hint ? '<div class="hint">' + hint + '</div>' : '') + '</div>';
}

function placeholderFoto(ev) {
  const cor = ev.cor || '#5a6472';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200">' +
    '<rect width="320" height="200" fill="' + cor + '" opacity="0.16"/>' +
    '<rect width="320" height="200" fill="none"/>' +
    '<circle cx="160" cy="86" r="30" fill="' + cor + '" opacity="0.34"/>' +
    '<rect x="70" y="130" width="180" height="10" rx="5" fill="' + cor + '" opacity="0.28"/>' +
    '<rect x="105" y="150" width="110" height="8" rx="4" fill="' + cor + '" opacity="0.2"/></svg>';
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

function fotoMini(ev) {
  const src = ev.dataUrl || placeholderFoto(ev);
  return '<div class="photo"><img src="' + src + '" alt="' + E(ev.descricao) + '">' +
    '<div class="cap">' + E(ev.descricao || ev.nome) + '<div class="sub">' + DB.fmtData(ev.criadaEm) + '</div></div></div>';
}

function baixarCsv(nome, linhas) {
  const csv = linhas.map(l => l.map(c => '"' + String(c === null || c === undefined ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  UI.toast('Arquivo ' + nome + ' gerado.', 'ok');
}
