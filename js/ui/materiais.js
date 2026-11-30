/* ============================================================
   ui/materiais.js — componentes compartilhados de materiais
   (painel admin, página do evento e página da atividade).
   Carregar depois de ui.js e ajudantes.js.
   ============================================================ */

/* Dispara o carregamento (se a lista estiver velha) e re-renderiza ao terminar.
   Chamar no mount() das telas. Depois do carregamento a lista está "fresca",
   então o novo render não dispara outro carregamento. */
function garantirMateriais() {
  if (!DB.materiaisDesatualizados(App.usuario)) return;
  DB.carregarMateriais(App.usuario)
    .then(() => App.render())
    .catch(e => UI.toast('Não foi possível carregar os materiais.', 'danger', e && e.message));
}

/* Cartão "Materiais" para participantes: só publicados, com Abrir e Baixar. */
function cartaoMateriais(titulo, itens, carregado) {
  let corpo;
  if (!carregado) corpo = '<div class="sub" style="padding:6px 0">Carregando materiais…</div>';
  else if (!itens.length) corpo = UI.vazio('📎', 'Nenhum material publicado ainda');
  else corpo = '<ul class="mat-lista">' + itens.map(itemMaterial).join('') + '</ul>';
  return '<div class="card"><div class="card-head"><div><h2>' + E(titulo) + '</h2>' +
    (carregado && itens.length ? '<div class="sub">' + itens.length + ' arquivo(s)</div>' : '') +
    '</div></div><div class="card-body">' + corpo + '</div></div>';
}

function itemMaterial(m) {
  const g = DB.grupoDoTipo(m.tipo);
  const mini = DB.miniaturaMaterial(m.id);
  const icone = mini
    ? '<img class="mat-mini" src="' + E(mini) + '" alt="" loading="lazy">'
    : '<span class="mat-ic" aria-hidden="true">' + g.ic + '</span>';
  return '<li class="mat-item">' + icone +
    '<div class="mat-info"><div class="mat-nome">' + E(m.nome) + '</div>' +
    (m.descricao ? '<div class="sub">' + E(m.descricao) + '</div>' : '') +
    '<div class="sub">' + g.nome + ' · ' + DB.fmtTamanho(m.tamanho) + ' · ' + DB.fmtData(m.criadaEm) + '</div></div>' +
    '<div class="mat-acoes">' +
      '<button class="btn btn-sm" data-mat-abrir="' + m.id + '">Abrir</button>' +
      '<button class="btn btn-sm" data-mat-baixar="' + m.id + '">Baixar</button>' +
    '</div></li>';
}

/* Liga os botões Abrir/Baixar dentro de root. */
function ligarMateriais(root) {
  UI.$$('[data-mat-abrir]', root).forEach(b => b.onclick = () => abrirMaterial(b, b.dataset.matAbrir, false));
  UI.$$('[data-mat-baixar]', root).forEach(b => b.onclick = () => abrirMaterial(b, b.dataset.matBaixar, true));
}

async function abrirMaterial(botao, id, baixar) {
  // Abre a aba já no clique (senão o navegador bloqueia o pop-up depois do await).
  const aba = baixar ? null : window.open('', '_blank');
  if (aba) aba.opener = null;
  botao.disabled = true;
  try {
    const url = await DB.urlMaterial(id, { baixar: baixar });
    if (baixar) {
      const a = document.createElement('a');
      a.href = url; a.rel = 'noopener'; a.download = '';
      document.body.appendChild(a); a.click(); a.remove();
    } else if (aba) aba.location.href = url;
    else window.open(url, '_blank');
  } catch (e) {
    if (aba) aba.close();
    UI.toast('Não foi possível abrir o arquivo.', 'danger', e && e.message);
  } finally { botao.disabled = false; }
}
