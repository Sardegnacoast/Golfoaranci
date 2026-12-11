/* ═══════════════════════════════════════════════════════════
   Welcome Golfo Aranci — Assistente chat (AI)
   Finestra di chat che risponde ai turisti usando i dati reali
   delle attività (la stessa tabella Supabase gestita da
   wga-admin), tramite una Edge Function che inoltra a OpenAI
   tenendo la chiave al sicuro lato server (mai esposta nel
   codice pubblico dell'app).
   ═══════════════════════════════════════════════════════════ */

const WGA_CHAT_ENDPOINT = WGA_SUPABASE_URL + '/functions/v1/chat-assistant';

let wgaChatHistory = [];
let wgaChatOpen = false;
let wgaChatBusy = false;

function wgaChatToggle() {
  wgaChatOpen = !wgaChatOpen;
  const panel = document.getElementById('wga-chat-panel');
  const fab = document.getElementById('wga-chat-fab');
  if (!panel || !fab) return;
  panel.classList.toggle('open', wgaChatOpen);
  fab.classList.toggle('hide', wgaChatOpen);
  if (wgaChatOpen && !wgaChatHistory.length) {
    wgaChatAppend('bot', wgaChatText('chat-intro', 'Ciao, sono Kevin! 👋 Chiedimi spiagge, locali, eventi o orari a Golfo Aranci.'));
    setTimeout(function () {
      const input = document.getElementById('wga-chat-input');
      if (input) input.focus();
    }, 200);
  }
}

function wgaChatText(key, fallback) {
  const lang = (typeof wgaCurrentLang !== 'undefined' && wgaCurrentLang) || 'it';
  const t = (typeof WGA_TRADUZIONI !== 'undefined' && WGA_TRADUZIONI[lang]) || {};
  return t[key] || fallback;
}

function wgaChatAppend(role, text) {
  const box = document.getElementById('wga-chat-messages');
  if (!box) return null;
  const div = document.createElement('div');
  div.className = 'wga-chat-msg ' + (role === 'user' ? 'user' : 'bot');
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
  return div;
}

async function wgaChatSend() {
  const input = document.getElementById('wga-chat-input');
  if (!input || wgaChatBusy) return;
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  wgaChatAppend('user', text);
  wgaChatHistory.push({ role: 'user', content: text });

  wgaChatBusy = true;
  const typing = wgaChatAppend('bot', wgaChatText('chat-typing', 'Kevin sta scrivendo…'));
  if (typing) typing.classList.add('typing');

  try {
    const res = await fetch(WGA_CHAT_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': WGA_SUPABASE_KEY,
        'Authorization': 'Bearer ' + WGA_SUPABASE_KEY
      },
      body: JSON.stringify({
        message: text,
        // Ultimi scambi già avvenuti (esclude il messaggio appena inviato,
        // che viene passato a parte come "message"): tiene il contesto
        // limitato per non far lievitare i costi delle chiamate a OpenAI.
        history: wgaChatHistory.slice(0, -1).slice(-8),
        lang: (typeof wgaCurrentLang !== 'undefined' && wgaCurrentLang) || 'it'
      })
    });
    const data = await res.json().catch(function () { return {}; });
    if (typing) typing.remove();
    if (!res.ok || !data.reply) {
      throw new Error((data && data.error) || ('HTTP ' + res.status));
    }
    wgaChatAppend('bot', data.reply);
    wgaChatHistory.push({ role: 'assistant', content: data.reply });
  } catch (e) {
    if (typing) typing.remove();
    wgaChatAppend('bot', wgaChatText('chat-error', 'Qualcosa è andato storto, riprova tra poco.'));
  } finally {
    wgaChatBusy = false;
  }
}
