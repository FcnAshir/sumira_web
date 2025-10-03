/* Lightweight Gemini-powered floating chatbot (client-only fetch to Google AI). */
(function () {
  const CHATBOT_ID = 'ai-chatbot';
  const STORAGE_KEY = 'ai_chat_history_v1';

  function getApiKey() {
    // Uses global if set; otherwise falls back to placeholder
    return window.GEMINI_API_KEY || 'YOUR_GEMINI_API_KEY_HERE';
  }

  function ensureContainer() {
    if (document.getElementById(CHATBOT_ID)) return;
    const container = document.createElement('div');
    container.id = CHATBOT_ID;
    container.innerHTML = [
      '<button class="chatbot-toggle" aria-label="Open AI chat">',
      '  <i class="fa-solid fa-comments"></i>',
      '</button>',
      '<div class="chatbot-panel" aria-hidden="true">',
      '  <div class="chatbot-header">',
      '    <div class="title">AGenetic AI Assistant</div>',
      '    <button class="chatbot-close" aria-label="Close">&times;</button>',
      '  </div>',
      '  <div class="chatbot-body">',
      '    <div class="messages" id="chatbot-messages"></div>',
      '  </div>',
      '  <form class="chatbot-input" id="chatbot-form">',
      '    <input type="text" id="chatbot-text" placeholder="Type your question..." autocomplete="off" required />',
      '    <button type="submit" class="send">Send</button>',
      '  </form>',
      '</div>'
    ].join('');
    document.body.appendChild(container);
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistory(history) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(-50)));
    } catch (e) {
      // ignore
    }
  }

  function renderHistory(messagesEl, history) {
    messagesEl.innerHTML = '';
    history.forEach(msg => appendMessage(messagesEl, msg.role, msg.content));
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function appendMessage(messagesEl, role, text) {
    const div = document.createElement('div');
    div.className = 'msg ' + (role === 'user' ? 'user' : 'assistant');
    div.textContent = text;
    messagesEl.appendChild(div);
  }

  async function callGemini(prompt, history) {
    const apiKey = getApiKey();
    if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE') {
      throw new Error('Gemini API key is missing. Set window.GEMINI_API_KEY or edit chatbot.js');
    }

    // Convert history to Gemini format
    const contents = [];
    history.forEach(h => {
      contents.push({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] });
    });
    contents.push({ role: 'user', parts: [{ text: prompt }] });

    const payload = { contents };

    const endpoints = [
      // Primary (v1)
      'https://generativelanguage.googleapis.com/v1/models/gemini-2.5-flash:generateContent',
      'https://generativelanguage.googleapis.com/v1/models/gemini-2.5-pro:generateContent',
      // Fallbacks (v1beta)
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-001:generateContent',
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent'
    ];

    let lastErrorText = '';
    for (let i = 0; i < endpoints.length; i++) {
      const url = endpoints[i] + '?key=' + encodeURIComponent(apiKey);
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (!resp.ok) {
          lastErrorText = await resp.text();
          continue; // try next endpoint
        }

        const data = await resp.json();
        const candidate = data.candidates && data.candidates[0];
        const part = candidate && candidate.content && candidate.content.parts && candidate.content.parts[0];
        const output = part && part.text ? part.text : 'Sorry, I could not generate a response.';
        return output;
      } catch (err) {
        lastErrorText = (err && err.message) ? err.message : 'Network error';
        continue;
      }
    }

    throw new Error('Gemini request failed across endpoints: ' + lastErrorText);
  }

  function wire() {
    ensureContainer();
    const panel = document.querySelector('#' + CHATBOT_ID + ' .chatbot-panel');
    const toggle = document.querySelector('#' + CHATBOT_ID + ' .chatbot-toggle');
    const closeBtn = document.querySelector('#' + CHATBOT_ID + ' .chatbot-close');
    const form = document.getElementById('chatbot-form');
    const input = document.getElementById('chatbot-text');
    const messagesEl = document.getElementById('chatbot-messages');

    let history = loadHistory();
    if (history.length === 0) {
      history = [{ role: 'assistant', content: 'Hello! I am your AI assistant. How can I help you today?' }];
    }
    renderHistory(messagesEl, history);

    function openPanel() {
      panel.setAttribute('aria-hidden', 'false');
      panel.classList.add('open');
      setTimeout(() => input.focus(), 0);
    }

    function closePanel() {
      panel.setAttribute('aria-hidden', 'true');
      panel.classList.remove('open');
    }

    toggle.addEventListener('click', openPanel);
    closeBtn.addEventListener('click', closePanel);

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      const prompt = input.value.trim();
      if (!prompt) return;
      input.value = '';

      appendMessage(messagesEl, 'user', prompt);
      history.push({ role: 'user', content: prompt });
      saveHistory(history);
      messagesEl.scrollTop = messagesEl.scrollHeight;

      const thinkingId = 'thinking-' + Date.now();
      const thinking = document.createElement('div');
      thinking.id = thinkingId;
      thinking.className = 'msg assistant';
      thinking.textContent = 'Thinking...';
      messagesEl.appendChild(thinking);
      messagesEl.scrollTop = messagesEl.scrollHeight;

      try {
        const answer = await callGemini(prompt, history);
        thinking.remove();
        appendMessage(messagesEl, 'assistant', answer);
        history.push({ role: 'assistant', content: answer });
        saveHistory(history);
        messagesEl.scrollTop = messagesEl.scrollHeight;
      } catch (err) {
        thinking.remove();
        const msg = 'Error: ' + (err && err.message ? err.message : 'Something went wrong.');
        appendMessage(messagesEl, 'assistant', msg);
        history.push({ role: 'assistant', content: msg });
        saveHistory(history);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})();


