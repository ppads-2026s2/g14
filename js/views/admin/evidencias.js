/* ============================================================
   F12 — Fotos dos eventos
   ============================================================ */
/* ============================================================
   F12 — Evidências
   ============================================================ */
Views.admin_evidencias = function () {
  return {
    titulo: 'Evidências dos eventos',
    crumb: 'Professor',
    sub: null,
    acoes: '<button class="btn btn-primary" id="addEv">+ Anexar evidência</button>',
    html: function () {
      const s = DB.state();
      let h = '';
      DB.eventosPorData(s.eventos).forEach(ev => {
        const fotos = s.evidencias.filter(x => x.eventoId === ev.id);
        if (!fotos.length) return;
        h += '<div class="card" style="margin-bottom:18px"><div class="card-head">' +
          '<div style="width:5px;height:30px;border-radius:3px;background:' + ev.cor + '"></div>' +
          '<div><h2>' + E(ev.titulo) + '</h2><div class="sub">' + fotos.length + ' evidência(s)</div></div></div>' +
          '<div class="card-body"><div class="photo-grid">';
        fotos.forEach(f => {
          const atv = f.atividadeId ? DB.atividade(f.atividadeId) : null;
          h += '<div class="photo"><img src="' + (f.dataUrl || placeholderFoto(f)) + '" alt="' + E(f.descricao) + '">' +
            '<div class="cap">' + E(f.descricao || f.nome) +
            '<div class="sub">' + (atv ? E(atv.titulo) : 'Evento geral') + '</div>' +
            '<div class="sub">' + DB.fmtData(f.criadaEm) + ' · ' + E(DB.usuario(f.autorId)?.nome || '') + '</div>' +
            '<button class="btn btn-sm btn-danger" style="margin-top:7px;width:100%" data-rmev="' + f.id + '">Remover</button>' +
            '</div></div>';
        });
        h += '</div></div></div>';
      });
      if (!s.evidencias.length) h = '<div class="card"><div class="card-body">' + UI.vazio('📷', 'Nenhuma evidência anexada') + '</div></div>';

      h += '<div class="card"><div class="card-head"><div><h2>Anexar rapidamente</h2>' +
        '</div></div>' +
        '<div class="card-body"><div class="dropzone" id="dz">📎 Clique aqui ou arraste fotografias (JPG, PNG, WEBP ou GIF)</div>' +
        '<input type="file" id="fl" accept="image/*" multiple class="hidden"></div></div>';
      return h;
    },
    mount: function (root) {
      const abrirForm = (arquivos) => formEvidencia(arquivos);
      if (UI.$('#addEv')) UI.$('#addEv').onclick = () => abrirForm(null);
      const dz = UI.$('#dz', root), fl = UI.$('#fl', root);
      if (dz) {
        dz.onclick = () => fl.click();
        dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
        dz.ondragleave = () => dz.classList.remove('over');
        dz.ondrop = e => {
          e.preventDefault(); dz.classList.remove('over');
          const fs = Array.from(e.dataTransfer.files || []);
          const imgs = fs.filter(f => /^image\//.test(f.type || ''));
          if (fs.length && !imgs.length)
            return UI.toast('Arquivo não suportado.', 'danger', 'Arraste apenas imagens (JPG, PNG, WEBP ou GIF).');
          if (imgs.length < fs.length) UI.toast((fs.length - imgs.length) + ' arquivo(s) ignorado(s)', 'warn', 'Só imagens são aceitas.');
          abrirForm(imgs);
        };
        fl.onchange = () => abrirForm(fl.files);
      }
      UI.$$('[data-rmev]', root).forEach(b => b.onclick = () => UI.confirmar('Remover evidência',
        'Remover permanentemente este registro?', () => { DB.removerEvidencia(b.dataset.rmev); UI.toast('Evidência removida.', 'ok'); App.render(); }, 'Remover', true));
    }
  };
};

function formEvidencia(arquivos) {
  const arq = arquivos && arquivos.length ? arquivos[0] : null;
  UI.modal({
    titulo: 'Anexar evidência',
    sub: arq ? arq.name : 'Associe a foto ao evento e, se quiser, à atividade.',
    corpo:
      (arq ? '' : '<div class="field"><label>Arquivo de imagem</label><input type="file" id="evFile" accept="image/*"><div class="help">Opcional no protótipo.</div></div>') +
      '<div class="field"><label>Evento</label><select id="evEv">' + UI.optEventos() + '</select></div>' +
      '<div class="field"><label>Atividade (opcional)</label><select id="evAtv"><option value="">— evento em geral —</option></select></div>' +
      '<div class="field"><label>Descrição</label><input type="text" id="evD" placeholder="Ex.: plateia durante a palestra de abertura"></div>' +
      UI.alerta('info', 'Respeite as regras institucionais de <b>uso de imagem</b> da universidade.'),
    acoes: '<button class="btn" data-fechar>Cancelar</button><button class="btn btn-primary" id="evOk">Anexar</button>',
    aoAbrir: ov => {
      const selEv = ov.querySelector('#evEv'), selAtv = ov.querySelector('#evAtv');
      const sincAtv = () => {
        selAtv.innerHTML = '<option value="">— evento em geral —</option>' +
          UI.optAtividades(null, a => a.eventoId === selEv.value);
      };
      selEv.onchange = sincAtv; sincAtv();
      ov.querySelector('#evOk').onclick = () => {
        const file = arq || (ov.querySelector('#evFile') && ov.querySelector('#evFile').files[0]);
        if (file && !/^image\//.test(file.type || ''))
          return UI.toast('Arquivo não suportado.', 'danger',
            '"' + file.name + '" não é uma imagem. Use JPG, PNG, WEBP ou GIF.');
        const dados = {
          eventoId: selEv.value, atividadeId: selAtv.value || null,
          nome: file ? file.name : 'registro-' + Date.now() + '.png',
          descricao: ov.querySelector('#evD').value.trim() || 'Registro do evento',
          autorId: App.usuario ? App.usuario.id : 'U2', cor: DB.evento(selEv.value)?.cor || '#5a6472', dataUrl: null
        };
        const concluir = () => { DB.salvarEvidencia(dados); UI.fecharModal(); UI.toast('Evidência anexada.', 'ok'); App.render(); };
        if (file) {
          const fr = new FileReader();
          fr.onload = () => {
            dados.dataUrl = fr.result;
            try { concluir(); }
            catch (e) { dados.dataUrl = null; concluir(); UI.toast('Imagem grande demais para o armazenamento local — anexada sem miniatura.', 'warn'); }
          };
          fr.readAsDataURL(file);
        } else concluir();
      };
    }
  });
}
