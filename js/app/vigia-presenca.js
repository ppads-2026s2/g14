/* ============================================================
   vigia-presenca.js — Vigia de presença: alerta o aluno quando a janela de check-in abre
   ============================================================ */

Object.assign(App, {
  /* ============================================================
     Vigia de presença — quando chega a hora da atividade, o aluno
     recebe o alerta para confirmar presença com a carteirinha.
     ============================================================ */
  pendenciasDePresenca() {
    if (!this.usuario || this.ehProfessor()) return [];
    return DB.inscricoesDoUsuario(this.usuario.id).filter(i => {
      if (i.status !== 'confirmada') return false;
      const a = DB.atividade(i.atividadeId);
      if (!a || a.status === 'cancelada') return false;
      if (DB.presencaDe(a.id, this.usuario.id)) return false;
      return DB.janelaCheckin(a).aberta;
    });
  },

  verificarPresenca() {
    const pend = this.pendenciasDePresenca();
    if (!pend.length) return;
    const alvo = pend.find(i => !this.alertaDispensado[i.id]);
    if (!alvo) return;
    if (document.querySelector('.overlay')) return;   // não interrompe outro diálogo
    abrirConfirmacaoPresenca(alvo.id);
  },

  iniciarVigia() {
    if (this.vigia) clearInterval(this.vigia);
    this.vigia = setInterval(() => {
      if (!this.usuario) return;
      this.verificarPresenca();
      const rel = document.getElementById('relogioTxt');
      if (rel) rel.textContent = textoRelogio();
    }, 15000);
  }
});
