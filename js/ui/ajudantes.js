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

/* Situação das horas de voluntariado: a informar, a validar ou validadas. */
function badgeVoluntario(v) {
  if (!v || !Number(v.horas || 0)) return '<span class="badge warn">horas a informar</span>';
  return v.validada === false
    ? '<span class="badge warn">horas a validar</span>'
    : '<span class="badge ok">horas validadas</span>';
}

/* Voluntário que valida presença: etiqueta e botão de liberar/retirar, usados nas listas de voluntários. */
function badgeValidaPresenca(v) {
  return DB.validaPresenca(v.eventoId, v.usuarioId) ? ' <span class="badge info">valida presença</span>' : '';
}
function botaoValidaPresenca(v) {
  const u = DB.usuario(v.usuarioId);
  if (!u || u.perfil !== 'aluno') return '';
  const ativo = DB.validaPresenca(v.eventoId, v.usuarioId);
  return '<button class="btn btn-sm' + (ativo ? '' : ' btn-dark') + '" data-valpresvol="' + v.id + '" aria-pressed="' + ativo +
    '" title="' + (ativo ? 'Este voluntário registra e valida presenças neste evento' : 'Permite que este voluntário registre e valide presenças neste evento') +
    '">' + (ativo ? 'Retirar validação de presença' : 'Liberar validação de presença') + '</button> ';
}
function ligarValidacaoPresenca(root) {
  UI.$$('[data-valpresvol]', root).forEach(b => b.onclick = async () => {
    const v = DB.state().voluntarios.find(x => x.id === b.dataset.valpresvol);
    if (!v) return;
    const ativar = !DB.validaPresenca(v.eventoId, v.usuarioId);
    b.disabled = true;
    const definir = DB.definirValidacaoPresencaRemota || DB.definirValidacaoPresenca;
    const r = await definir(v.eventoId, v.usuarioId, ativar, App.usuario.id);
    UI.toast(r.ok ? (r.msg || 'Validação de presença atualizada.') : 'Não foi possível alterar a validação de presença.',
      r.ok ? 'ok' : 'danger', r.ok ? null : r.msg);
    App.render();
  });
}

/* Card do aluno voluntário, mostrado na página do evento e da atividade. */
function cardVoluntario(v) {
  if (!v) return '';
  const ev = DB.evento(v.eventoId);
  const atv = v.atividadeId ? DB.atividade(v.atividadeId) : null;
  const horas = Number(v.horas || 0);
  const pendente = v.validada === false && horas > 0;
  return '<div class="card"><div class="card-head"><div><h2>Você é voluntário neste evento</h2>' +
    '<div class="sub">' + E(v.funcao) + (atv ? ' · ' + E(atv.titulo) : '') + '</div></div>' +
    '<div class="right">' + badgeVoluntario(v) + '</div></div><div class="card-body">' +
    '<dl class="kv">' +
      '<dt>Evento</dt><dd>' + E(ev ? ev.titulo : '—') + '</dd>' +
      (atv ? '<dt>Atividade</dt><dd>' + E(atv.titulo) + '</dd>' : '') +
      '<dt>Função</dt><dd>' + E(v.funcao) + '</dd>' +
      '<dt>Horas</dt><dd>' + (horas ? horas + 'h de ' + (v.tipo === 'apo' ? 'APO' : 'AC') : 'a informar') + '</dd>' +
      '<dt>Situação</dt><dd>' + (pendente ? 'aguardando validação do professor'
        : (horas ? 'validadas' : 'sem horas lançadas')) + '</dd>' +
    '</dl>' +
    '<div class="divider"></div>' +
    (DB.validaPresenca(v.eventoId, v.usuarioId)
      ? '<a class="btn btn-primary btn-block" href="#/admin/checkin" style="margin-bottom:8px">Validar presenças deste evento</a>' : '') +
    '<a class="btn btn-dark btn-block" href="#/minhas/ac">Ver minhas atividades complementares</a>' +
    (pendente ? '<div class="txt-sub" style="margin-top:8px">As horas entram no seu extrato depois que o professor validar.</div>' : '') +
    '</div></div>';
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
