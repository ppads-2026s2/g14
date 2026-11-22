/* Estado em memória. Entidades ligadas ao Supabase não são persistidas localmente. */
(function (DB) {
  const { iso, uid } = DB;
  const KEY = 'sge_fci_v2';
  const REMOTO = ['usuarios', 'locais', 'eventos', 'atividades', 'inscricoes', 'presencas'];
  let S = null;
  let estadoLegado = false;
  let gravacaoPendente = Promise.resolve();
  let gravacaoAgendada = false;

  function load() {
    if (S) return S;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        S = JSON.parse(raw);
        if (S && S.versao === 7) {
          if (!Array.isArray(S.presencas)){
            S.presencas = [];
          }
          estadoLegado = REMOTO.some(k => Array.isArray(S[k]));
          return S;
        }
      }
    } catch (e) { /* armazenamento indisponível: estado de demonstração em memória */ }
    S = DB.seed();
    estadoLegado = false;
    save();
    return S;
  }


  function persistirLocal() {
    const snapshot = Object.assign({}, S);

    // Remove os dados gerenciados pelo Supabase.
    REMOTO.forEach(k => {
      delete snapshot[k];
    });

    // Mantém as presenças no armazenamento local
    // enquanto a integração ao Supabase não estiver pronta.
    snapshot.presencas = Array.isArray(S.presencas)
      ? S.presencas
      : [];

    try {
      localStorage.setItem(KEY, JSON.stringify(snapshot));
    } catch (e) {
      console.error('Erro ao salvar dados locais:', e);
    }
  }


  function agendarSupabase() {
    if (!DB.agendarGravacaoSupabase || gravacaoAgendada) return gravacaoPendente;
    gravacaoAgendada = true;
    gravacaoPendente = gravacaoPendente.catch(() => {}).then(() => Promise.resolve().then(() => {
      gravacaoAgendada = false;
      return DB.agendarGravacaoSupabase();
    }));
    gravacaoPendente.catch(e => {
      console.error('Falha ao gravar alterações no Supabase:', e);
    });
    return gravacaoPendente;
  }

  // Persiste apenas a sessão/preferências locais, sem iniciar gravação no banco.
  // Usar para autenticação, logout e restauração da sessão.
  function saveLocal() {
    if (!S) return;
    persistirLocal();
  }
  function save() {
    if (!S) return;
    saveLocal();
    agendarSupabase();
  }
  function reset(entidades) {
    S = Object.assign(DB.seed(), entidades);
    estadoLegado = false;
    saveLocal();
    return S;
  }
  function state() { return S || load(); }
  function aguardarPersistencia() { return gravacaoPendente; }
  function temEstadoLegado() { return estadoLegado; }
  function marcarEstadoLegadoMigrado() { estadoLegado = false; }

  function log(acao, usuarioId) {
    state().log.unshift({ id: uid('LG'), quando: iso(new Date()), usuarioId: usuarioId || S.sessaoId, acao });
    S.log = S.log.slice(0, 200); save();
  }

  Object.assign(DB, {
    load, save, saveLocal, reset, state, log, aguardarPersistencia,
    tentarPersistencia: agendarSupabase, temEstadoLegado, marcarEstadoLegadoMigrado
  });
})(DB);
