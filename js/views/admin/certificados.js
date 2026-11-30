/* ============================================================
   F10 — Emissão e conferência de certificados
   ============================================================ */
/* ============================================================
   F10 — Certificados (emissão em lote + verificação)
   ============================================================ */
Views.admin_certificados = function () {
  return {
    titulo: 'Certificados',
    crumb: 'Professor',
    html: function () {
      const s = DB.state();
      const podeEmitir = App.pode('certificados');
      const encerradas = s.atividades.filter(a => ['encerrada', 'realizada'].includes(DB.situacao(a)));
      let h = '<div class="grid' + (podeEmitir ? ' g-2-1' : '') + '">';

      if (podeEmitir) {
      h += '<div class="card"><div class="card-head"><div><h2>Emissão por atividade</h2>' +
        '<div class="sub">Exige presença validada.</div></div></div><div class="card-body tight">';
      if (!encerradas.length) h += UI.vazio('📜', 'Nenhuma atividade encerrada ainda');
      else {
        h += '<div class="table-wrap"><table><thead><tr><th>Atividade</th><th>Data</th><th class="num">Presenças</th>' +
          '<th class="num">Emitidos</th><th class="num">Pendentes</th><th></th></tr></thead><tbody>';
        encerradas.forEach(a => {
          const presencas = DB.presencasDaAtividade(a.id);
          const validadas = presencas.filter(p => p.validada).length;
          const aguardandoValidacao = DB.presencasPendentes(a.id).length;
          const emit = s.certificados.filter(c => c.atividadeId === a.id && !c.revogado).length;
          /* Pendentes = inscritos elegíveis que ainda não receberam o certificado.
             Usa a mesma regra de DB.emitirCertificados (RN09): presença validada,
             salvo quando a própria atividade dispensa presença. */
          const pend = DB.inscricoesDaAtividade(a.id).filter(ins => {
            if (ins.status === 'cancelada' || ins.status === 'espera') return false;
            if (DB.certificadoDe(a.id, ins.usuarioId)) return false;
            return !a.exigePresencaParaCertificado || DB.temPresencaValidada(a.id, ins.usuarioId);
          }).length;
          h += '<tr><td style="font-weight:600">' + E(a.titulo) + '<div class="sub">' + E(DB.evento(a.eventoId)?.sigla || '') + ' · ' + a.cargaHoraria + 'h</div></td>' +
            '<td class="nowrap">' + DB.fmtData(a.inicio) + '</td>' +
            '<td class="num">' + validadas + (aguardandoValidacao ? '<div class="sub">' + aguardandoValidacao + ' a validar</div>' : '') + '</td>' +
            '<td class="num">' + emit + '</td>' +
            '<td class="num">' + (pend ? '<span class="badge warn">' + pend + '</span>' : '—') + '</td>' +
            '<td style="text-align:right"><button class="btn btn-sm ' + (pend ? 'btn-primary' : '') + '" data-emitir="' + a.id + '">' +
              (pend ? 'Emitir ' + pend : 'Reprocessar') + '</button></td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div>';
      }

      h += '<div class="stack">';
      h += '<div class="card"><div class="card-head"><div><h2>Verificar autenticidade</h2>' +
        '</div></div><div class="card-body">' +
        '<div class="field"><input type="text" id="vCod" class="mono" placeholder="CERT-2026-XXXX-XXXX-XXXX"></div>' +
        '<button class="btn btn-dark btn-block" id="vOk">Conferir código</button>' +
        '<div id="vRes" style="margin-top:14px"></div></div></div>';

      const ultimos = s.certificados.slice(-6).reverse();
      h += '<div class="card"><div class="card-head"><h2>Emitidos recentemente</h2></div><div class="card-body tight">';
      if (!ultimos.length) h += UI.vazio('📄', 'Nenhum certificado emitido');
      else {
        h += '<div class="table-wrap"><table><tbody>';
        ultimos.forEach(c => {
          h += '<tr><td><b>' + E(DB.nomeCertificado(c)) + '</b>' +
            '<div class="sub">' + E((DB.atividade(c.atividadeId) || {}).titulo || '') + '</div>' +
            '<div class="mono sub">' + E(c.codigo) + '</div></td>' +
            '<td style="text-align:right"><a class="btn btn-sm" href="#/certificado/' + c.id + '">Abrir</a></td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '</div></div></div></div>';
      return h;
    },
    mount: function (root) {
      UI.$$('[data-emitir]', root).forEach(b => b.onclick = () => {
        const r = DB.emitirCertificados(b.dataset.emitir);
        if (r.erro) return UI.toast('Não foi possível emitir', 'danger', r.erro);
        UI.toast(r.emitidos + ' certificado(s) emitido(s).', r.emitidos ? 'ok' : 'warn',
          (r.jaExistiam ? r.jaExistiam + ' já existiam. ' : '') +
          (r.pendentesValidacao ? r.pendentesValidacao + ' aguardam validação de presença. ' : '') +
          (r.semPresenca ? r.semPresenca + (r.semPresenca === 1 ? ' sem presença.' : ' sem presenças.') : ''));
        App.render();
      });
      const ok = UI.$('#vOk', root), campo = UI.$('#vCod', root);
      const conferir = () => {
        const r = DB.verificarCertificado(campo.value);
        const box = UI.$('#vRes');
        if (!r.valido) { box.innerHTML = UI.alerta('danger', E(r.msg)); return; }
        box.innerHTML = '<div class="alert ok"><span class="ic">✓</span><div><b>Certificado válido</b>' +
          '<div>' + E(r.usuario.nome) + (r.usuario.ra ? ' (RA ' + E(r.usuario.ra) + ')' : '') + '</div>' +
          '<div>' + E(r.atividade.titulo) + ' — ' + r.certificado.cargaHoraria + 'h</div>' +
          '<div class="sub">Emitido em ' + DB.fmtDataHora(r.certificado.emitidoEm) + '</div></div></div>' +
          '<a class="btn btn-sm btn-block" href="#/certificado/' + r.certificado.id + '">Abrir documento</a>';
      };
      if (ok) ok.onclick = conferir;
      if (campo) campo.onkeydown = e => { if (e.key === 'Enter') conferir(); };
    }
  };
};
