/* ═══════════════════════════════════════════════════════════
   Welcome Golfo Aranci — Notifiche locali (PWA)
   Funzionano dal browser/PWA senza bisogno di un server push.
   Due tipi di messaggio:
   1) Messaggio del giorno scritto a mano (WGA_DAILY_MESSAGES)
   2) Promemoria generico a rotazione, se non c'è un messaggio per oggi
   ═══════════════════════════════════════════════════════════ */

const WGA_NOTIF_KEY = 'wga_notif_enabled';
const WGA_NOTIF_LASTSHOWN_KEY = 'wga_notif_last_shown';

/* Promemoria generici di riserva — usati quando per la data odierna
   non è stato scritto un messaggio specifico qui sotto. Ruotano automaticamente. */
const WGA_GENERIC_MESSAGES = [
  "Scopri cosa fare oggi a Golfo Aranci! 🌊",
  "Hai già dato un'occhiata alle spiagge vicino a te? 📍",
  "Un aperitivo al tramonto? Guarda i locali consigliati 🍹",
  "Nuovi eventi e offerte ti aspettano nell'app ☀️"
];

/* ✏️ MESSAGGIO DEL GIORNO — modifica questa lista per mandare un'offerta
   o un evento specifico in un giorno preciso.
   Formato chiave: "YYYY-MM-DD" (es. "2026-09-01").
   Se la data di oggi non è qui sotto, viene usato un messaggio generico. */
const WGA_DAILY_MESSAGES = {
  // "2026-09-01": "🎉 Stasera Sagra del Pesce in piazza dalle 19:00!",
  // "2026-09-05": "🍹 Aperitivo 2x1 al Sunset Bar fino alle 20:00",
};

function wgaTodayKey() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function wgaTodayMessage() {
  const key = wgaTodayKey();
  if (WGA_DAILY_MESSAGES[key]) return WGA_DAILY_MESSAGES[key];
  const idx = new Date().getDate() % WGA_GENERIC_MESSAGES.length;
  return WGA_GENERIC_MESSAGES[idx];
}

function wgaNotifEnabled() {
  return localStorage.getItem(WGA_NOTIF_KEY) === '1';
}

/* True dentro l'app nativa Capacitor (iOS/Android), false nel sito/PWA nel browser.
   Nell'app nativa il WebView NON implementa l'API browser "Notification": le push
   vere passano da OneSignal (già inizializzato su "deviceready" in index.html). */
function wgaIsNativeApp() {
  return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
}

/* Imposta lo stato iniziale dell'interruttore nella schermata Profilo */
function initNotifToggle() {
  const toggle = document.getElementById('notif-toggle');
  if (!toggle) return;
  if (wgaIsNativeApp() && window.OneSignal && OneSignal.User && OneSignal.User.pushSubscription) {
    try {
      toggle.checked = !!OneSignal.User.pushSubscription.optedIn;
      localStorage.setItem(WGA_NOTIF_KEY, toggle.checked ? '1' : '0');
      /* Tiene l'interruttore sincronizzato se lo stato reale cambia dopo
         (es. l'utente nega il permesso di sistema dopo aver attivato il toggle). */
      OneSignal.User.pushSubscription.addEventListener('change', function (state) {
        const t = document.getElementById('notif-toggle');
        const opted = !!(state && state.current && state.current.optedIn);
        if (t) t.checked = opted;
        localStorage.setItem(WGA_NOTIF_KEY, opted ? '1' : '0');
      });
      return;
    } catch (e) {
      console.warn('[WGA] initNotifToggle OneSignal fallito:', e);
    }
  }
  toggle.checked = wgaNotifEnabled();
}

/* Chiamata dall'interruttore nella schermata Profilo (onchange) */
function toggleNotifications(enabled) {
  /* App nativa: usa OneSignal (già collegato alle push reali), non l'API
     browser "Notification" che dentro il WebView non esiste mai. */
  if (wgaIsNativeApp()) {
    /* Salva subito la preferenza scelta dall'utente e lascia l'interruttore
       così com'è: prima il bug faceva scattare indietro il toggle, senza
       nessun avviso, ogni volta che OneSignal non era ancora pronto
       (es. subito dopo l'apertura dell'app, prima che "deviceready" avesse
       finito di inizializzarlo). */
    localStorage.setItem(WGA_NOTIF_KEY, enabled ? '1' : '0');
    if (!window.OneSignal || !OneSignal.User || !OneSignal.User.pushSubscription || !OneSignal.Notifications) {
      console.warn('[WGA] OneSignal non ancora pronto: preferenza salvata, verra\' applicata al prossimo avvio.');
      return;
    }
    if (!enabled) {
      try { OneSignal.User.pushSubscription.optOut(); } catch (e) { console.warn('[WGA] OneSignal optOut fallito:', e); }
      return;
    }
    /* Attivazione: NON basta pushSubscription.optIn() da solo. Se il permesso di
       sistema (iOS/Android) e' gia' stato negato in passato, optIn() non fa
       assolutamente nulla (nessun popup, nessun errore) e l'interruttore torna
       OFF in silenzio non appena arriva l'evento 'change' di OneSignal -- da qui
       il bug "il tasto non fa nulla". requestPermission(true) gestisce anche il
       caso "permesso gia' negato": con fallbackToSettings=true mostra un alert
       che rimanda l'utente alle Impostazioni di sistema dell'app per abilitarlo
       manualmente, invece di fallire in silenzio. */
    OneSignal.Notifications.requestPermission(true).then(function (granted) {
      if (granted) {
        try { OneSignal.User.pushSubscription.optIn(); } catch (e) { console.warn('[WGA] OneSignal optIn fallito:', e); }
      } else {
        localStorage.setItem(WGA_NOTIF_KEY, '0');
        const t = document.getElementById('notif-toggle'); if (t) t.checked = false;
      }
    }).catch(function (e) {
      console.warn('[WGA] OneSignal requestPermission fallito:', e);
    });
    return;
  }

  /* Sito/PWA nel browser: notifiche locali via API standard del browser. */
  if (enabled) {
    if (!("Notification" in window)) {
      alert("Il tuo browser non supporta le notifiche.");
      const t = document.getElementById('notif-toggle'); if (t) t.checked = false;
      return;
    }
    Notification.requestPermission().then(function (perm) {
      if (perm === "granted") {
        localStorage.setItem(WGA_NOTIF_KEY, '1');
        wgaCheckAndShowDaily(true);
      } else {
        localStorage.setItem(WGA_NOTIF_KEY, '0');
        const t = document.getElementById('notif-toggle'); if (t) t.checked = false;
      }
    }).catch(function () {
      const t = document.getElementById('notif-toggle'); if (t) t.checked = false;
    });
  } else {
    localStorage.setItem(WGA_NOTIF_KEY, '0');
  }
}

/* Mostra la notifica del giorno se non è già stata mostrata oggi
   (force=true la mostra comunque, usato appena l'utente attiva l'interruttore) */
function wgaCheckAndShowDaily(force) {
  if (!wgaNotifEnabled()) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const today = wgaTodayKey();
  const lastShown = localStorage.getItem(WGA_NOTIF_LASTSHOWN_KEY);
  if (!force && lastShown === today) return;

  const body = wgaTodayMessage();
  const show = function (reg) {
    if (reg && reg.showNotification) {
      reg.showNotification("Welcome Golfo Aranci", { body: body });
    } else {
      try { new Notification("Welcome Golfo Aranci", { body: body }); } catch (e) {}
    }
    localStorage.setItem(WGA_NOTIF_LASTSHOWN_KEY, today);
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready.then(show).catch(function () { show(null); });
  } else {
    show(null);
  }
}

document.addEventListener("DOMContentLoaded", function () {
  initNotifToggle();
  wgaCheckAndShowDaily(false);
});
