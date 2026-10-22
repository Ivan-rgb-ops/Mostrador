/*! Chatbot Creator widget — pegá un <script src=".../widget.js" data-bot="ID" defer></script> en tu web */
(function () {
  if (window.__ccWidgetLoaded) return;
  var script = document.currentScript || document.querySelector('script[data-bot][src*="widget.js"]');
  if (!script) return;
  var botId = script.getAttribute('data-bot');
  if (!botId) return console.warn('[chatbot] falta data-bot');
  window.__ccWidgetLoaded = true;
  var origin = new URL(script.src).origin;
  var api = origin + '/api/public/bots/' + botId;

  var sid;
  try {
    sid = localStorage.getItem('cc_sid_' + botId);
    if (!sid) { sid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)).replace(/-/g, ''); localStorage.setItem('cc_sid_' + botId, sid); }
  } catch (e) { sid = 's' + Date.now() + Math.random().toString(36).slice(2); }

  fetch(api + '/config').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(init).catch(function () {});

  function esc(s) { return s.replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function md(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\n/g, '<br>');
  }

  function onColor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#fff';
    var l = [0, 2, 4].map(function (i) { var c = parseInt(m[1].slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]) > 0.4 ? '#11162a' : '#fff';
  }

  // Íconos de avatar (mismas claves que client/src/components/Icon.jsx). Si el valor no es una clave, se muestra como texto (emoji heredado).
  var ICONS = {
    chat: '<path d="M4 5h16v11H11l-4 3.5V16H4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    headset: '<path d="M5 14v-2a7 7 0 0 1 14 0v2"/><rect x="3.5" y="13" width="3.5" height="5.5" rx="1.5"/><rect x="17" y="13" width="3.5" height="5.5" rx="1.5"/><path d="M19 18.5c0 1.5-2 2.5-5 2.5"/>',
    bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
    bulb: '<path d="M9 17.5h6M10 20.5h4"/><path d="M12 3.5a6 6 0 0 0-3.4 10.9c.6.5.9 1.1.9 1.8v.3h5v-.3c0-.7.3-1.3.9-1.8A6 6 0 0 0 12 3.5z"/>',
    leaf: '<path d="M5 19c0-8 4-13 14-14 0 9-4 14-12 14"/><path d="M5 19c2-4 5-7 9-9"/>',
    fork: '<path d="M7 3v8a2 2 0 0 0 2 2v8"/><path d="M5 3v6M9 3v6"/><path d="M16 21V3c-2.5 1.5-3.5 4.5-3.5 8H16"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><path d="M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5"/>',
    send: '<path d="M4 12l16-8-6 17-3-7z"/><path d="M11 14l4-4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>'
  };
  function svg(name, size) {
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>';
  }
  function avatar(v, size) { return ICONS[v] ? svg(v, size) : '<span aria-hidden="true" style="font-size:' + Math.round(size * 0.9) + 'px;line-height:1">' + esc(v || '') + '</span>'; }

  function init(cfg) {
    var a = cfg.appearance || {}, color = a.color || '#2646d6', dark = a.theme === 'dark', left = a.position === 'left';
    var av = a.avatar || 'chat';
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;bottom:0;' + (left ? 'left' : 'right') + ':0;z-index:2147483000;';
    var root = host.attachShadow({ mode: 'open' });
    var on = onColor(color), bg = dark ? '#141726' : '#ffffff', fg = dark ? '#eceef7' : '#11162a', soft = dark ? '#232739' : '#eef0f5', line = dark ? '#2f344a' : '#dfe2ea';
    var side = left ? 'left' : 'right', origin = 'bottom ' + side;
    root.innerHTML = '<style>' +
      ':host{all:initial}*{box-sizing:border-box;font-family:"Schibsted Grotesk",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
      '.fab{position:fixed;bottom:20px;' + side + ':20px;width:60px;height:60px;border-radius:50%;border:0;background:' + color + ';color:' + on + ';cursor:pointer;box-shadow:0 10px 26px -6px rgba(17,22,42,.45);display:grid;place-items:center;transition:transform .35s cubic-bezier(.34,1.56,.64,1),box-shadow .25s;animation:enter .6s cubic-bezier(.34,1.56,.64,1) .4s both}' +
      '.fab::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid ' + color + ';opacity:0;animation:ring 1.8s ease-out 1.4s 2}' +
      '.fab:hover{transform:scale(1.08) rotate(-4deg);box-shadow:0 14px 30px -6px rgba(17,22,42,.5)}.fab:active{transform:scale(.95)}' +
      '.fab .i-open,.fab .i-close{position:absolute;display:grid;place-items:center;transition:transform .35s cubic-bezier(.22,1,.36,1),opacity .2s}.fab .i-close{opacity:0;transform:rotate(-90deg) scale(.6)}' +
      '.fab[aria-expanded=true] .i-open{opacity:0;transform:rotate(90deg) scale(.6)}.fab[aria-expanded=true] .i-close{opacity:1;transform:none}' +
      '@keyframes enter{from{opacity:0;transform:scale(.4) translateY(20px)}}@keyframes ring{0%{opacity:.7;transform:scale(1)}100%{opacity:0;transform:scale(1.7)}}' +
      '.fab:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid ' + color + ';outline-offset:2px}' +
      '.panel{position:fixed;bottom:94px;' + side + ':20px;width:380px;max-width:calc(100vw - 24px);height:580px;max-height:calc(100vh - 114px);background:' + bg + ';color:' + fg + ';border:1px solid ' + line + ';border-radius:20px;box-shadow:0 30px 60px -20px rgba(17,22,42,.45);display:none;flex-direction:column;overflow:hidden;transform-origin:' + origin + '}' +
      '.panel.open{display:flex;animation:in .38s cubic-bezier(.34,1.3,.64,1) both}@keyframes in{from{opacity:0;transform:translateY(14px) scale(.9)}}' +
      '@media (prefers-reduced-motion:reduce){.panel.open,.fab,.m,.fab::after{animation:none}.fab,.fab *{transition:none}}' +
      '@media (max-width:480px){.panel{bottom:0;' + side + ':0;width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;border-radius:0;border:0}}' +
      'header{background:' + color + ';color:' + on + ';padding:14px 16px;display:flex;align-items:center;gap:12px}' +
      '.av{width:40px;height:40px;border-radius:50%;background:rgba(255,255,255,.2);display:grid;place-items:center;flex:none}' +
      'header div.t{flex:1;min-width:0}header b{font-size:15px;display:block;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}header small{opacity:.88;font-size:12px;display:flex;align-items:center;gap:6px}header small::before{content:"";width:7px;height:7px;border-radius:50%;background:#4ade80;box-shadow:0 0 0 2px rgba(255,255,255,.25)}' +
      '.x{background:none;border:0;color:' + on + ';border-radius:10px;width:34px;height:34px;cursor:pointer;display:grid;place-items:center;transition:background-color .2s,transform .3s cubic-bezier(.22,1,.36,1)}.x:hover{background:rgba(255,255,255,.18);transform:rotate(90deg)}' +
      '.msgs{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px;scroll-behavior:smooth}' +
      '.m{max-width:84%;padding:10px 14px;border-radius:16px;font-size:14.5px;line-height:1.45;word-wrap:break-word;overflow-wrap:anywhere;animation:pop .38s cubic-bezier(.34,1.56,.64,1) both}@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.92)}}' +
      '.m.bot{background:' + soft + ';border-bottom-left-radius:5px;align-self:flex-start;transform-origin:0 100%}.m.user{background:' + color + ';color:' + on + ';border-bottom-right-radius:5px;align-self:flex-end;transform-origin:100% 100%}' +
      '.m a{color:inherit;text-decoration:underline}' +
      '.sug{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px}.sug button{border:1.5px solid ' + fg + ';color:' + fg + ';background:transparent;border-radius:999px;padding:6px 13px;font-size:13px;cursor:pointer;transition:transform .25s cubic-bezier(.34,1.56,.64,1),background-color .2s}.sug button:hover{transform:translateY(-2px);background:' + soft + '}' +
      '.dots{display:inline-flex;gap:4px;padding:5px 1px}.dots i{width:7px;height:7px;border-radius:50%;background:' + fg + ';opacity:.4;animation:b 1s ease-in-out infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}@keyframes b{30%{transform:translateY(-5px);opacity:1}60%,100%{transform:none;opacity:.4}}' +
      'form{display:flex;gap:8px;padding:12px;border-top:1px solid ' + line + '}' +
      'input{flex:1;min-width:0;border:1px solid ' + line + ';background:' + bg + ';color:' + fg + ';border-radius:12px;padding:11px 13px;font-size:14.5px;transition:border-color .2s,box-shadow .25s}input:focus{outline:none;border-color:' + color + ';box-shadow:0 0 0 4px ' + color + '29}' +
      '.send{border:0;background:' + color + ';color:' + on + ';border-radius:12px;width:46px;cursor:pointer;display:grid;place-items:center;transition:transform .25s cubic-bezier(.34,1.56,.64,1),opacity .2s}.send:hover:not(:disabled){transform:scale(1.06)}.send:disabled{opacity:.45;cursor:default}' +
      '</style>' +
      '<button class="fab" aria-label="Abrir chat" aria-expanded="false"><span class="i-open">' + avatar(av, 28) + '</span><span class="i-close">' + svg('close', 26) + '</span></button>' +
      '<section class="panel" role="dialog" aria-label="Chat con ' + esc(cfg.name) + '">' +
      '<header><div class="av">' + avatar(av, 22) + '</div><div class="t"><b>' + esc(a.title || cfg.name) + '</b><small>Asistente con IA</small></div><button class="x" aria-label="Cerrar chat">' + svg('close', 20) + '</button></header>' +
      '<div class="privacy-note" style="padding:10px 16px;font-size:12px;line-height:1.6;border-bottom:1px solid ' + line + '">La IA puede equivocarse. No compartas datos sensibles. El negocio puede revisar este chat. <a style="color:inherit;text-decoration:underline" href="' + esc(origin) + '/privacidad" target="_blank" rel="noopener noreferrer">Privacidad</a> · <a style="color:inherit;text-decoration:underline" href="' + esc(origin) + '/datos" target="_blank" rel="noopener noreferrer">Tus datos</a></div>' +
      '<div class="msgs" aria-live="polite"></div><div class="sug"></div>' +
      '<form><input type="text" maxlength="2000" placeholder="Escribí tu mensaje…" aria-label="Mensaje" autocomplete="off"><button class="send" type="submit" aria-label="Enviar">' + svg('send', 20) + '</button></form>' +
      '</section>';

    var fab = root.querySelector('.fab'), panel = root.querySelector('.panel'), msgs = root.querySelector('.msgs'),
      form = root.querySelector('form'), input = root.querySelector('input'), send = root.querySelector('.send'), sug = root.querySelector('.sug');

    function add(role, text) {
      var d = document.createElement('div'); d.className = 'm ' + role; d.innerHTML = md(text);
      msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
    }
    function toggle(open) {
      panel.classList.toggle('open', open); fab.setAttribute('aria-expanded', open);
      fab.setAttribute('aria-label', open ? 'Cerrar chat' : 'Abrir chat');
      if (open) setTimeout(function () { input.focus(); }, 50);
    }
    fab.onclick = function () { toggle(!panel.classList.contains('open')); };
    root.querySelector('.x').onclick = function () { toggle(false); fab.focus(); };
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') { toggle(false); fab.focus(); } });

    add('bot', cfg.welcomeMessage || '¡Hola!');
    (cfg.suggestions || []).forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.onclick = function () { ask(s); };
      sug.appendChild(b);
    });

    function ask(text) {
      sug.innerHTML = ''; add('user', text); input.value = ''; send.disabled = true;
      var typing = add('bot', ''); typing.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      fetch(api + '/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sid, message: text }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Error'); return j; }); })
        .then(function (j) { typing.innerHTML = md(j.reply); })
        .catch(function (e) { typing.innerHTML = md(e.message || 'No pude responder. Probá de nuevo.'); })
        .then(function () { send.disabled = false; msgs.scrollTop = msgs.scrollHeight; input.focus(); });
    }
    form.onsubmit = function (e) { e.preventDefault(); var t = input.value.trim(); if (t && !send.disabled) ask(t); };

    document.body.appendChild(host);
  }
})();
