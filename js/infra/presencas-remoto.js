
/* Integração de presenças com o Supabase — Sprint 4 */
(function (DB) {
  const state = () => DB.state();

  function idBanco(tabela, id) {
    return DB.idBanco(tabela, id);
  }

  function legado(tabela, uuid) {
    return uuid
      ? (DB.idLegadoDoBanco(tabela, uuid) || uuid)
      : null;
  }

  function mapear(r) {
    const avulso = r.metodo === 'avulso' ? {
      nome: r.nome_avulso,
      email: r.email_avulso || '',
      ra: r.ra_avulso || ''
    } : null;

    return {
      id: r.id,
      bancoId: r.id,
      atividadeId: legado('atividade', r.atividade_id),
      usuarioId: legado('usuario', r.usuario_id),
      inscricaoId: r.inscricao_id || null,
      avulso,
      horario: r.horario,
      metodo: r.metodo,
      origem: r.origem,
      operadorId: legado('usuario', r.operador_id),
      validada: !!r.validada,
      validadaPor: legado('usuario', r.validada_por),
      foraDaJanela: !!r.fora_da_janela
    };
  }

  async function recarregarPresencas() {
    const sessao = state().sessaoId;
    const { data: { user } = {}, error: authError } =
      await supabaseClient.auth.getUser();

    if (authError) throw new Error('Não foi possível verificar a sessão para carregar presenças.');
    if (!user) {
      limparPresencasRemotas();
      return [];
    }

    const { data, error } = await supabaseClient
      .from('presenca')
      .select(
        'id,atividade_id,usuario_id,inscricao_id,' +
        'nome_avulso,email_avulso,ra_avulso,horario,' +
        'metodo,origem,operador_id,validada,' +
        'validada_por,fora_da_janela'
      )
      .order('horario', { ascending: false });

    if (error) {
      throw new Error(
        'Não foi possível consultar presenças: ' + error.message
      );
    }

    if (sessao !== state().sessaoId) return [];
    const presencas = (data || [])
      .map(mapear)
      .filter(p =>
        p.atividadeId &&
        (!p.usuarioId || DB.usuario(p.usuarioId))
      );

    state().presencas = (state().presencas || []).filter(p => !p.bancoId).concat(presencas);
    return presencas;
  }

  function limparPresencasRemotas() {
    state().presencas = (state().presencas || []).filter(p => !p.bancoId);
  }

  async function chamar(funcao, params) {
    try {
      const { data, error } =
        await supabaseClient.rpc(funcao, params);

      if (error) {
        return {
          ok: false,
          msg: 'Erro do Supabase: ' + error.message
        };
      }

      const r = data || {
        ok: false,
        msg: 'Resposta vazia do Supabase.'
      };

      if (r.ok) {
        try {
          await recarregarPresencas();
        } catch (erro) {
          return {
            ...r,
            listaAtualizada: false,
            msg: (r.msg || 'Operação realizada.') +
              ' O banco confirmou a operação, mas a lista não atualizou: ' +
              erro.message
          };
        }
      }

      return r;
    } catch (erro) {
      return {
        ok: false,
        msg: 'Não foi possível comunicar com o Supabase: ' +
          erro.message
      };
    }
  }

  async function checkinRemoto(
    atividadeId, identificador, metodo, _operadorId, opts
  ) {
    const valor = String(identificador ?? '').trim();
    if (!atividadeId || !valor || !['qr', 'nfc', 'manual'].includes(metodo)) {
      return { ok: false, msg: 'Selecione a atividade e informe um identificador válido.' };
    }
    let atividadeBanco;
    try { atividadeBanco = idBanco('atividade', atividadeId); }
    catch (erro) { return { ok: false, msg: erro.message }; }
    const r = await chamar('registrar_presenca_inscrito', {
      p_atividade: atividadeBanco,
      p_identificador: valor,
      p_metodo: metodo,
      p_ignorar_janela: !!opts?.ignorarJanela
    });
    if (!r.ok) return r;
    const presenca = r.listaAtualizada === false ? null : (state().presencas || [])
      .find(p => p.bancoId && p.bancoId === r.presenca_id && p.atividadeId === atividadeId);
    return { ...r, presenca, usuario: presenca ? DB.usuario(presenca.usuarioId) : null };
  }

  async function registrarParticipanteAvulsoRemoto(
    atividadeId, dados, _operadorId, opts
  ) {
    const nome = String(dados?.nome || '').trim();
    const email = String(dados?.email || '').trim();
    const ra = String(dados?.ra || '').trim();
    if (!atividadeId || !nome || (!email && !ra)) {
      return { ok: false, msg: 'Selecione a atividade e informe nome e e-mail ou RA.' };
    }
    return chamar('registrar_presenca_avulso', {
      p_atividade: idBanco('atividade', atividadeId),
      p_nome: nome,
      p_email: email || null,
      p_ra: ra || null,
      p_ignorar_janela: !!opts?.ignorarJanela
    });
  }

  function validarPresencaRemota(presencaId) {
    return chamar('validar_presenca_remota', {
      p_presenca: presencaId
    });
  }

  function validarTodasPresencasRemotas(atividadeId) {
    return chamar('validar_todas_presencas_remotas', {
      p_atividade: idBanco('atividade', atividadeId)
    });
  }

  function removerPresencaRemota(presencaId) {
    return chamar('remover_presenca_remota', {
      p_presenca: presencaId
    });
  }

  Object.assign(DB, {
    recarregarPresencas,
    limparPresencasRemotas,
    checkinRemoto,
    registrarParticipanteAvulsoRemoto,
    validarPresencaRemota,
    validarTodasPresencasRemotas,
    removerPresencaRemota
  });
})(DB);
