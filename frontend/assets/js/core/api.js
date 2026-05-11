/**
 * api.js — Wrapper centralizado para todas as chamadas à API REST.
 * Lê o token do localStorage e injeta no header Authorization.
 */
const API_BASE = 'http://localhost:3000/api';

const api = {
  /**
   * GET request com query params opcionais.
   */
  async get(path, params = {}) {
    const url = new URL(API_BASE + path);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
    const res = await fetch(url.toString(), { headers: this._headers() });
    return this._handle(res);
  },

  /**
   * POST request com body JSON.
   */
  async post(path, body = {}) {
    const res = await fetch(API_BASE + path, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(body),
    });
    return this._handle(res);
  },

  /**
   * PUT request com body JSON.
   */
  async put(path, body = {}) {
    const res = await fetch(API_BASE + path, {
      method: 'PUT',
      headers: this._headers(),
      body: JSON.stringify(body),
    });
    return this._handle(res);
  },

  /**
   * DELETE request com body opcional.
   */
  async delete(path, body = null) {
    const options = {
      method: 'DELETE',
      headers: this._headers(),
    };
    if (body) options.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, options);
    return this._handle(res);
  },

  /** Headers padrão com JWT se disponível. */
  _headers() {
    const token = localStorage.getItem('fuel_token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  },

  /** Handle response: lança erro com mensagem do backend. */
  async _handle(res) {
    let data;
    try { data = await res.json(); } catch { data = {}; }
    if (!res.ok) {
      const err = new Error(data.error || `Erro ${res.status}`);
      err.status = res.status;
      err.data   = data;
      throw err;
    }
    return data;
  },
};

window.api = api;

/** Utility: Debounce para inputs de busca. */
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/** Utility: Renderiza controles de paginação. */
function renderPagination(containerId, currentPage, totalPages, onPageChange) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = `<div class="pagination-controls">`;
  
  // Botão Anterior
  html += `<button class="pagination-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="window._changePage(${currentPage - 1})"><i class="fas fa-chevron-left"></i></button>`;

  // Páginas
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
      html += `<button class="pagination-btn ${i === currentPage ? 'active' : ''}" onclick="window._changePage(${i})">${i}</button>`;
    } else if (i === currentPage - 2 || i === currentPage + 2) {
      html += `<span class="pagination-dots">...</span>`;
    }
  }

  // Botão Próximo
  html += `<button class="pagination-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="window._changePage(${currentPage + 1})"><i class="fas fa-chevron-right"></i></button>`;
  
  html += `</div>`;
  container.innerHTML = html;

  // Handler global temporário para os botões gerados
  window._changePage = onPageChange;
}

window.debounce = debounce;
window.renderPagination = renderPagination;
