/* ============================================================
   app.js — Objeto App e o estado da interface (sessão, filtros e abas de cada tela)
   ============================================================ */

const App = {
  usuario: null,
  filtros: { periodo: 'futuros' },
  aba: null,
  semana: null,
  agendaBusca: {},
  checkinAtv: null,
  checkinMetodo: 'nfc',
  eadAtv: null,
  dashEvento: '',
  relBusca: '',
  relFiltro: {},
  // locaisFiltro: { q: '', tipo: '', sit: '' },   // filtros do cadastro de locais (US02)
  alertaDispensado: {},   // avisos de presença já fechados nesta sessão
  vigia: null
};
