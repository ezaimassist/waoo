// pokegrounds: aggiunte alla pagina del gioco di ClientLab (iniettate da Caddy prima di </head>).
// - toglie il codice monouso ?auth= dall'indirizzo dopo l'avvio (ricaricando si torna al portale per un codice nuovo);
// - su telefono/tablet: schermo intero + orizzontale, avviso "gira il telefono", tocco -> mouse, tastiera per la chat.
(() => {
  'use strict';
  const isMobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

  // 1) Codice monouso: il gioco lo legge all'avvio (script di pagina); dopo il "load" lo togliamo dall'indirizzo.
  addEventListener('load', () => {
    const q = new URLSearchParams(location.search);
    if (!q.has('auth')) return;
    q.delete('auth');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : ''));
  });

  if (!isMobile) return;

  const css = `
    #pg-overlay{position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:#0b1118f2;color:#e8f1f7;
      font:600 18px system-ui,sans-serif;text-align:center;padding:24px;touch-action:none}
    #pg-overlay[hidden]{display:none}
    #pg-overlay button{margin-top:18px;font:700 18px system-ui,sans-serif;border:0;border-radius:14px;padding:16px 26px;
      background:#2f8f6a;color:#fff}
    #pg-rotate{font-size:64px;line-height:1;display:block;margin-bottom:12px}
    #pg-kbd{position:fixed;right:10px;bottom:10px;z-index:40;width:46px;height:46px;border-radius:50%;border:0;
      background:#0b1118b3;color:#fff;font-size:22px}
    #pg-input{position:fixed;left:-1000px;top:0;opacity:0;width:10px;height:10px}
    canvas#screen{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  const ready = () => {
    const canvas = document.getElementById('screen');
    if (!canvas) return;

    // 2) Avvio: serve un tocco per chiedere schermo intero e orientamento orizzontale (i browser lo richiedono).
    const overlay = document.createElement('div'); overlay.id = 'pg-overlay';
    document.body.appendChild(overlay);
    const portrait = () => matchMedia('(orientation: portrait)').matches;
    let started = false;
    const render = () => {
      if (!started) {
        overlay.innerHTML = '<div><span id="pg-rotate">📱↻</span>Per giocare: schermo intero e telefono in orizzontale.<br><button id="pg-play">Tocca per giocare</button></div>';
        overlay.hidden = false;
        overlay.querySelector('#pg-play').onclick = start;
      } else if (portrait()) {
        overlay.innerHTML = '<div><span id="pg-rotate">↻</span>Gira il telefono in orizzontale</div>';
        overlay.hidden = false;
      } else overlay.hidden = true;
    };
    async function start() {
      started = true;
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { /* iOS Safari: non supportato */ }
      try { await screen.orientation.lock('landscape'); } catch { /* serve lo schermo intero; alcuni browser non lo permettono */ }
      render();
      canvas.focus();
    }
    addEventListener('resize', render);
    screen.orientation?.addEventListener?.('change', render);
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && started) { started = false; render(); } });
    render();

    // 3) Tocco -> mouse: tocco = clic sinistro, trascinare = muovere col tasto premuto, pressione lunga = clic destro.
    const fire = (type, t, button = 0) => canvas.dispatchEvent(new MouseEvent(type, {
      clientX: t.clientX, clientY: t.clientY, button, buttons: type === 'mouseup' ? 0 : 1 << (button === 2 ? 1 : 0), bubbles: true, cancelable: true }));
    let longTimer = 0, longFired = false, startPoint = null, lastTouch = -1e9;
    // Dopo un tocco alcuni browser emulano anche loro mousedown/mouseup: li scartiamo (sono "trusted"), così il gioco
    // riceve un solo clic, quello generato qui sotto.
    for (const type of ['mousedown', 'mouseup', 'mousemove']) {
      canvas.addEventListener(type, (e) => {
        if (e.isTrusted && performance.now() - lastTouch < 800) { e.stopImmediatePropagation(); e.preventDefault(); }
      }, true);
    }
    canvas.addEventListener('touchstart', (e) => {
      lastTouch = performance.now();
      if (e.touches.length !== 1) return;
      e.preventDefault();
      const t = e.touches[0]; startPoint = { x: t.clientX, y: t.clientY }; longFired = false;
      fire('mousemove', t);
      longTimer = setTimeout(() => { longFired = true; fire('mousedown', t, 2); fire('mouseup', t, 2); }, 550);
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1 || !startPoint) return;
      e.preventDefault();
      const t = e.touches[0];
      if (Math.hypot(t.clientX - startPoint.x, t.clientY - startPoint.y) > 12 && longTimer) {
        clearTimeout(longTimer); longTimer = 0;
        if (!longFired) fire('mousedown', { clientX: startPoint.x, clientY: startPoint.y });
      }
      fire('mousemove', t);
    }, { passive: false });
    canvas.addEventListener('touchend', (e) => {
      lastTouch = performance.now();
      if (!startPoint) return;
      e.preventDefault();
      const t = e.changedTouches[0];
      if (longTimer) { clearTimeout(longTimer); longTimer = 0; if (!longFired) { fire('mousedown', t); fire('mouseup', t); } }
      else if (!longFired) fire('mouseup', t);
      startPoint = null;
    }, { passive: false });

    // 4) Tastiera per la chat: un campo nascosto apre la tastiera del telefono e inoltra i caratteri al gioco.
    const input = document.createElement('input'); input.id = 'pg-input'; input.autocapitalize = 'off'; input.autocomplete = 'off';
    const kbd = document.createElement('button'); kbd.id = 'pg-kbd'; kbd.textContent = '⌨'; kbd.title = 'Tastiera';
    document.body.append(input, kbd);
    const KEYS = { Enter: 13, Backspace: 8, Escape: 27, Tab: 9 };
    const key = (k, code) => {
      for (const type of ['keydown', 'keyup']) {
        const ev = new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true });
        Object.defineProperty(ev, 'keyCode', { get: () => code });
        canvas.dispatchEvent(ev);
      }
    };
    kbd.addEventListener('click', () => { input.value = ''; input.focus(); });
    input.addEventListener('input', () => {
      for (const ch of input.value) key(ch, ch.toUpperCase().charCodeAt(0));
      input.value = '';
    });
    input.addEventListener('keydown', (e) => {
      if (KEYS[e.key]) { key(e.key, KEYS[e.key]); e.preventDefault(); if (e.key === 'Enter') input.blur(); }
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
