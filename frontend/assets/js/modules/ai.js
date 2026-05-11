/**
 * ai.js — Chat Inteligente com Claude 3.5 Sonnet
 */
let _chatHistory = [];
let _fleetContext = null;

document.addEventListener('DOMContentLoaded', async () => {
  requireAuth();
  renderUserInfo();
  applyNavPermissions();
  
  await loadFleetContext();
  // Boas-vindas inicial
  renderChat();
});

async function loadFleetContext() {
  try {
    const res = await api.get('/fuel/stats', { period: 'mes' });
    _fleetContext = res.data;
    const statusEl = document.getElementById('fleet-sync-status');
    if (statusEl) statusEl.textContent = 'Sincronizado com os dados de ' + new Date().toLocaleDateString();
  } catch (err) {
    console.error('Erro ao carregar contexto da frota', err);
    _fleetContext = null;
  }
}

function addMessage(role, text) {
  _chatHistory.push({ role, text });
  renderChat();
}

function renderChat() {
  const container = document.getElementById('chat-messages');
  if (!container) return;

  if (_chatHistory.length === 0) {
    container.innerHTML = `
      <div class="message ai">
        Olá! Sou o seu Consultor Inteligente de Gestão de Frota. 
        Analisei os dados de abastecimento e consumo do mês corrente.
        <br><br>
        <b>Posso ajudá-lo a:</b>
        <ul>
          <li>Identificar motoristas com consumo anómalo</li>
          <li>Comparar a eficiência real vs metas por marca</li>
          <li>Calcular o impacto financeiro (prejuízo) de desvios</li>
          <li>Sugerir ações de auditoria baseadas em padrões</li>
        </ul>
        Como posso ajudar hoje?
      </div>
    `;
    return;
  }

  container.innerHTML = _chatHistory.map(m => `
    <div class="message-wrapper" style="display:flex; gap:12px; margin-bottom:20px; ${m.role === 'user' ? 'flex-direction:row-reverse' : ''}">
      <div class="avatar" style="width:36px; height:36px; border-radius:50%; background:${m.role === 'user' ? 'var(--accent)' : 'linear-gradient(135deg, #0f172a, #1e293b)'}; display:flex; align-items:center; justify-content:center; color:white; flex-shrink:0; border:2px solid var(--border)">
        <i class="fas fa-${m.role === 'user' ? 'user' : 'brain'}"></i>
      </div>
      <div class="message ${m.role}" style="max-width:80%; padding:14px 18px; border-radius:18px; font-size:14px; line-height:1.6; white-space:pre-wrap; box-shadow:var(--shadow-sm); ${m.role === 'user' ? 'background:var(--accent); color:white; border-bottom-right-radius:2px;' : 'background:var(--bg-card); color:var(--text-primary); border:1px solid var(--border); border-bottom-left-radius:2px;'}">
        ${m.text}
      </div>
    </div>
  `).join('');

  container.scrollTop = container.scrollHeight;
}

async function sendMessage() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  
  const msg = input.value.trim();
  if (!msg) return;

  addMessage('user', msg);
  input.value = '';

  const typingIndicator = document.getElementById('typing-indicator');
  if (typingIndicator) typingIndicator.style.display = 'block';

  try {
    const res = await api.post('/ai/chat', { 
      message: msg, 
      context: _fleetContext 
    });
    
    if (typingIndicator) typingIndicator.style.display = 'none';
    
    if (res.success) {
      addMessage('assistant', res.data.text);
    } else {
      addMessage('assistant', '⚠️ Erro: ' + (res.error || 'Não foi possível obter resposta.'));
    }
  } catch (err) {
    if (typingIndicator) typingIndicator.style.display = 'none';
    addMessage('assistant', '❌ Falha na comunicação com o servidor de IA. Verifique a sua ligação.');
  }
}

function setQuestion(q) {
  const input = document.getElementById('chat-input');
  if (input) {
    input.value = q;
    sendMessage();
  }
}

// Global exposure
window.sendMessage = sendMessage;
window.setQuestion = setQuestion;
