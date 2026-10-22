// Íconos propios, un solo trazo (1.75, puntas redondas) para todo el producto.
// Las claves de avatar (chat, headset, bag…) también las entiende server/public/widget.js.
export const PATHS = {
  // fuentes de conocimiento
  file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M9 12h6M9 16h4" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  text: <><path d="M4 6h16M4 11h16M4 16h10" /></>,
  qa: <><path d="M4 5h12v8H9l-3 3v-3H4z" /><path d="M18 9h2v9h-2v2l-3-2h-5v-2" /></>,
  // avatares del chatbot
  chat: <><path d="M4 5h16v11H11l-4 3.5V16H4z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  headset: <><path d="M5 14v-2a7 7 0 0 1 14 0v2" /><rect x="3.5" y="13" width="3.5" height="5.5" rx="1.5" /><rect x="17" y="13" width="3.5" height="5.5" rx="1.5" /><path d="M19 18.5c0 1.5-2 2.5-5 2.5" /></>,
  bag: <><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></>,
  bulb: <><path d="M9 17.5h6M10 20.5h4" /><path d="M12 3.5a6 6 0 0 0-3.4 10.9c.6.5.9 1.1.9 1.8v.3h5v-.3c0-.7.3-1.3.9-1.8A6 6 0 0 0 12 3.5z" /></>,
  leaf: <><path d="M5 19c0-8 4-13 14-14 0 9-4 14-12 14" /><path d="M5 19c2-4 5-7 9-9" /></>,
  fork: <><path d="M7 3v8a2 2 0 0 0 2 2v8" /><path d="M5 3v6M9 3v6" /><path d="M16 21V3c-2.5 1.5-3.5 4.5-3.5 8H16" /></>,
  star: <><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z" /></>,
  spark: <><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /><path d="M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5" /></>,
  // interfaz
  back: <><path d="M15 5l-7 7 7 7" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7v.1" /></>,
  trash: <><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" /></>,
  send: <><path d="M4 12l16-8-6 17-3-7z" /><path d="M11 14l4-4" /></>,
  close: <><path d="M6 6l12 12M18 6L6 18" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  reset: <><path d="M4 12a8 8 0 1 0 2.5-5.8" /><path d="M4 4v4.5h4.5" /></>,
};

export const AVATAR_KEYS = ['chat', 'headset', 'bag', 'bulb', 'leaf', 'fork', 'star', 'spark'];
export const AVATAR_LABELS = { chat: 'Chat', headset: 'Atención', bag: 'Tienda', bulb: 'Ideas', leaf: 'Hoja', fork: 'Gastronomía', star: 'Estrella', spark: 'Destello' };

export default function Icon({ name, size, ...rest }) {
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true" width={size} height={size} {...rest}>{PATHS[name]}</svg>;
}

// Avatar del chatbot: clave de ícono, o el emoji que haya guardado una versión anterior.
export function Avatar({ value, size }) {
  if (value && PATHS[value]) return <Icon name={value} size={size} />;
  return <span aria-hidden="true" style={size ? { fontSize: size * 0.9, lineHeight: 1 } : null}>{value || ''}</span>;
}

// Color de texto legible sobre un fondo hex (WCAG: elige el de mayor contraste).
export function onColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? '#11162a' : '#ffffff';
}
