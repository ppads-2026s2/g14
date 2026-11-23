/* Operações confirmadas pela API e condicionadas à versão que o cliente leu. */
(function (DB) {
  function filtrar(consulta, anterior) {
    for (const [coluna, valor] of Object.entries(anterior)) {
      if (valor === null) consulta = consulta.is(coluna, null);
      else if (['string', 'number', 'boolean'].includes(typeof valor)) consulta = consulta.eq(coluna, valor);
    }
    return consulta;
  }

  async function confirmar(consulta, tabela, acao, quantidade) {
    const { data, error } = await consulta.select('*');
    if (error) {
      const detalhe = error.code === '42501' ? 'Seu perfil não tem permissão para esta operação.' : error.message;
      throw new Error('Não foi possível ' + acao + ' em ' + tabela + '. ' + detalhe);
    }
    if (!Array.isArray(data) || data.length !== quantidade) {
      throw new Error('O Supabase não confirmou a operação em ' + tabela +
        '. O registro pode ter mudado no servidor ou estar indisponível para seu perfil.');
    }
    return data;
  }

  async function gravar(tabela, dados, anterior) {
    const registros = supabaseClient.from(tabela);
    const consulta = anterior ? filtrar(registros.update(dados), anterior) : registros.insert(dados);
    const [linha] = await confirmar(consulta, tabela, 'salvar', 1);
    return linha;
  }

  async function excluir(tabela, anterior) {
    await confirmar(filtrar(supabaseClient.from(tabela).delete(), anterior), tabela, 'excluir', 1);
  }

  DB.escritasSupabase = { gravar, excluir };
})(DB);
