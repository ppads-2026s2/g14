/* ============================================================
   registro.js — Registro das telas: cada arquivo de views/ acrescenta
   uma função Views.<nome> que devolve { titulo, html, mount... }.
   O roteador (app/render.js) procura a tela por esse nome.
   ============================================================ */
const Views = window.Views || (window.Views = {});
