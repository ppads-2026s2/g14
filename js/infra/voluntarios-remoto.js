/* Voluntários liberados para validar presença, guardados no Supabase (tabela voluntario_presenca).
   Uma linha por evento + voluntário: existir a linha é estar liberado. */
(function (DB) {
  const TABELA = 'voluntario_presenca';
  const MIGRATION = 'supabase/migrations/20261207_voluntario_valida_presenca.sql';
  const state = () => DB.state();
  const legado = (tabela, uuid) => uuid ? (DB.idLegadoDoBanco(tabela, uuid) || uuid) : null;

  function mensagem(error) {
    const texto = (error && error.message) || 'erro desconhecido';
    if ((error && ['42P01', 'PGRST205'].includes(error.code)) || /could not find the table|does not exist/i.test(texto))
      return 'O banco ainda não tem a tabela ' + TABELA + '. Aplique ' + MIGRATION + ' no Supabase.';
    if ((error && error.code === '42501') || /row-level security/i.test(texto))
      return 'Seu perfil não tem permissão para alterar quem valida presença neste evento.';
    return 'Erro do Supabase: ' + texto;
  }

  async function recarregarValidadoresPresenca() {
    const sessao = state().sessaoId;
    const { data, error } = await supabaseClient.from(TABELA)
      .select('evento_id,usuario_id,ativado_por,ativado_em');
    if (error) throw new Error(mensagem(error));
    if (sessao !== state().sessaoId) return [];
    const lista = (data || []).map(r => ({
      eventoId: legado('evento', r.evento_id),
      usuarioId: legado('usuario', r.usuario_id),
      ativadoPor: legado('usuario', r.ativado_por),
      ativadoEm: r.ativado_em
    })).filter(x => DB.evento(x.eventoId));
    state().validadoresPresenca = lista;
    DB.saveLocal();
    return lista;
  }

  async function gravar(evId, uId, ativo, atorId) {
    const chave = { evento_id: DB.idBanco('evento', evId), usuario_id: DB.idBanco('usuario', uId) };
    const tabela = supabaseClient.from(TABELA);
    if (!ativo) return tabela.delete().eq('evento_id', chave.evento_id).eq('usuario_id', chave.usuario_id);
    const r = await tabela.insert(Object.assign({ ativado_por: DB.idBanco('usuario', atorId) }, chave));
    // Linha repetida: já estava liberado no banco.
    return r && r.error && r.error.code === '23505' ? { error: null } : r;
  }

  /** O banco confirma primeiro; só então a liberação vale na tela. */
  async function definirValidacaoPresencaRemota(evId, uId, ativo, atorId) {
    const negado = DB.autorizarValidacaoPresenca(evId, uId, atorId);
    if (negado) return { ok: false, msg: negado };
    try {
      const { error } = await gravar(evId, uId, ativo, atorId) || {};
      if (error) return { ok: false, msg: mensagem(error) };
    } catch (erro) {
      return { ok: false, msg: 'Não foi possível comunicar com o Supabase: ' + erro.message };
    }
    return DB.definirValidacaoPresenca(evId, uId, ativo, atorId);
  }

  // Remover o voluntário do evento retira também a liberação gravada no banco.
  const removerOriginal = DB.removerVoluntario;
  DB.removerVoluntario = function (id) {
    const v = (state().voluntarios || []).find(x => x.id === id);
    const liberado = !!v && DB.validaPresenca(v.eventoId, v.usuarioId);
    const r = removerOriginal(id);
    if (liberado && !DB.validaPresenca(v.eventoId, v.usuarioId)) {
      Promise.resolve().then(() => gravar(v.eventoId, v.usuarioId, false))
        .catch(e => console.error('Falha ao retirar a validação de presença no Supabase:', e));
    }
    return r;
  };

  Object.assign(DB, { recarregarValidadoresPresenca, definirValidacaoPresencaRemota });
})(DB);
