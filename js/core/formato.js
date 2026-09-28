/* ============================================================
   formato.js — Formatação de datas e horas para exibição.
   ============================================================ */
(function (DB) {

  /* ---------- formatação (usada também pelo restante do app) ---------- */
  const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
  const DIAS = ['dom','seg','ter','qua','qui','sex','sáb'];
  function fmtData(d) { const x = new Date(d); return String(x.getDate()).padStart(2,'0') + ' ' + MESES[x.getMonth()] + ' ' + x.getFullYear(); }
  function fmtDataCurta(d) { const x = new Date(d); return String(x.getDate()).padStart(2,'0') + '/' + String(x.getMonth()+1).padStart(2,'0'); }
  function fmtHora(d) { const x = new Date(d); return String(x.getHours()).padStart(2,'0') + ':' + String(x.getMinutes()).padStart(2,'0'); }
  function fmtDiaSemana(d) { return DIAS[new Date(d).getDay()]; }
  function fmtDataHora(d) { return fmtData(d) + ' · ' + fmtHora(d); }
  function fmtPeriodo(ini, fim) {
    const a = new Date(ini), b = new Date(fim);
    const mesmoDia = a.toDateString() === b.toDateString();
    return mesmoDia ? fmtData(ini) + ' · ' + fmtHora(ini) + '–' + fmtHora(fim)
                    : fmtDataHora(ini) + ' → ' + fmtDataHora(fim);
  }

  Object.assign(DB, {
    fmtData, fmtDataCurta, fmtHora, fmtDiaSemana, fmtDataHora, fmtPeriodo
  });
})(DB);
