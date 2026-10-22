import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import ChatPreview from '../components/ChatPreview.jsx';
import Icon, { Avatar, AVATAR_KEYS, AVATAR_LABELS, onColor } from '../components/Icon.jsx';
import { useCountUp } from '../hooks.js';
import { BotMcpTools } from './McpPage.jsx';

const TABS = [
  ['knowledge', 'Conocimiento'],
  ['behavior', 'Comportamiento'],
  ['tools', 'Herramientas MCP'],
  ['look', 'Apariencia'],
  ['install', 'Instalar'],
  ['chats', 'Conversaciones'],
];
const SWATCHES = ['#2646d6', '#11162a', '#e0412b', '#0e7c5a', '#7a3fd1', '#d9680f', '#c2306f', '#f2b705'];
const LANGS = ['español', 'English', 'português', 'français', 'italiano', 'Deutsch'];

// Campos editables que se guardan con el botón "Guardar".
const pick = (b) => ({
  name: b.name, description: b.description, systemPrompt: b.systemPrompt, welcomeMessage: b.welcomeMessage,
  fallbackMessage: b.fallbackMessage, language: b.language, strictMode: b.strictMode, temperature: b.temperature,
  suggestions: [...(b.suggestions || []), '', '', '', ''].slice(0, 4),
  allowedDomains: (b.allowedDomains || []).join('\n'),
  mcpTools: b.mcpTools || [],
  appearance: { color: '#2646d6', position: 'right', theme: 'light', avatar: 'chat', title: '', ...b.appearance },
});

function Tabs({ tab, onChange }) {
  const wrap = useRef(null);
  const [ink, setInk] = useState({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = wrap.current?.querySelector('[aria-selected="true"]');
      if (el) setInk({ x: el.offsetLeft, w: el.offsetWidth });
    };
    measure();
    window.addEventListener('resize', measure);
    document.fonts?.ready.then(measure);
    return () => window.removeEventListener('resize', measure);
  }, [tab]);
  return (
    <div className="tabs" role="tablist" ref={wrap}>
      {TABS.map(([k, label]) => (
        <button key={k} role="tab" className="tab" aria-selected={tab === k} onClick={() => onChange(k)}>{label}</button>
      ))}
      <span className="tab-ink" aria-hidden="true" style={{ transform: `translateX(${ink.x}px)`, width: ink.w }} />
    </div>
  );
}

export default function BotEditor() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'knowledge';

  const [bot, setBot] = useState(null);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState('');
  const [info, setInfo] = useState({ provider: '', publicUrl: location.origin });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    Promise.all([api.get(`/bots/${id}`), api.get('/bots/providers/status')])
      .then(([b, p]) => {
        setBot(b.bot);
        const f = pick(b.bot);
        setForm(f); setSaved(JSON.stringify(f)); setInfo(p);
      })
      .catch((e) => setErr(e.message));
  }, [id]);

  const dirty = form && JSON.stringify(form) !== saved;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setLook = (patch) => setForm((f) => ({ ...f, appearance: { ...f.appearance, ...patch } }));

  const save = useCallback(async () => {
    setSaving(true);
    try {
      const body = { ...form, allowedDomains: form.allowedDomains.split('\n') };
      const { bot: b } = await api.put(`/bots/${id}`, body);
      setBot(b);
      const f = pick(b);
      setForm(f); setSaved(JSON.stringify(f));
      toast('Cambios guardados');
    } catch (e) { toast(e.message, 'err'); }
    setSaving(false);
  }, [form, id, toast]);

  // Ctrl/Cmd+S guarda.
  useEffect(() => {
    const h = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (dirty && !saving) save(); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [dirty, saving, save]);

  // Avisar si hay cambios sin guardar al cerrar la pestaña.
  useEffect(() => {
    const h = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  async function remove() {
    if (!confirm(`¿Eliminar "${bot.name}"? Se borran también su conocimiento y sus conversaciones.`)) return;
    try { await api.del(`/bots/${id}`); nav('/app'); } catch (e) { toast(e.message, 'err'); }
  }

  if (err) return <main className="wrap page"><Link to="/app" className="back"><Icon name="back" />Mis chatbots</Link><div className="err" style={{ marginTop: 16 }}>{err}</div></main>;
  if (!bot || !form) return <main className="wrap page" aria-busy="true"><div className="skeleton sk-title" /><div className="skeleton sk-block" /></main>;

  const previewBot = { ...bot, ...form, suggestions: form.suggestions.filter(Boolean) };

  return (
    <main className="wrap page">
      <Link to="/app" className="back"><Icon name="back" />Mis chatbots</Link>
      <div className="ed-head">
        <div className="bot-av lg" style={{ background: form.appearance.color, color: onColor(form.appearance.color) }}><Avatar value={form.appearance.avatar} /></div>
        <h1>{form.name || 'Sin nombre'}</h1>
        <span className="grow" />
        <span className={`dirty${dirty ? ' on' : ''}`} aria-live="polite">{dirty ? 'Cambios sin guardar' : ''}</span>
        <button className="btn primary" onClick={save} disabled={!dirty || saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>

      {info.provider === 'mock' && (
        <div className="banner" role="note">
          <b>Modo demo:</b> las respuestas son simuladas con tu conocimiento. Para usar Groq, configurá <code>LLM_PROVIDER=groq</code> y <code>GROQ_API_KEY</code> en el archivo <code>.env</code> del servidor y reinicialo.
        </div>
      )}
      {info.configured === false && (
        <div className="banner" role="status">
          <b>IA pendiente de activar:</b> falta la API key de {info.provider}. Configurala en el archivo <code>.env</code> del servidor y reinicialo. Ya podés cargar información y guardar tu bot.
        </div>
      )}

      <div className="ed">
        <div className="ed-main">
          <Tabs tab={tab} onChange={(k) => setParams({ tab: k }, { replace: true })} />
          <div className="tabpanel" key={tab} role="tabpanel">
            {tab === 'knowledge' && <Knowledge botId={id} />}
            {tab === 'behavior' && <Behavior form={form} set={set} onDelete={remove} />}
            {tab === 'tools' && <BotMcpTools form={form} set={set} />}
            {tab === 'look' && <Look form={form} setLook={setLook} />}
            {tab === 'install' && <Install id={id} publicUrl={info.publicUrl} configured={info.generative} form={form} savedDomains={bot.allowedDomains} set={set} />}
            {tab === 'chats' && <Chats botId={id} />}
          </div>
        </div>

        <aside className="preview-col"><ChatPreview key={id} bot={previewBot} /></aside>
      </div>
    </main>
  );
}

/* ---------------- Conocimiento ---------------- */
const ICONS = { text: 'text', qa: 'qa', url: 'link', file: 'file' };
const KB = { text: 'Texto', qa: 'Pregunta y respuesta', url: 'Sitio web', file: 'Archivo' };

function Knowledge({ botId }) {
  const toast = useToast();
  const [sources, setSources] = useState(null);
  const [mode, setMode] = useState('text');
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ title: '', content: '', question: '', answer: '', url: '' });
  const [over, setOver] = useState(false);
  const fileRef = useRef(null);

  const load = useCallback(() => api.get(`/bots/${botId}/sources`).then((r) => setSources(r.sources)).catch((e) => toast(e.message, 'err')), [botId, toast]);
  useEffect(() => { load(); }, [load]);

  async function run(fn, okMsg) {
    setBusy(true);
    try { await fn(); await load(); toast(okMsg); } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  }

  const addText = (e) => { e.preventDefault(); run(async () => { await api.post(`/bots/${botId}/sources/text`, { title: f.title, content: f.content }); setF((x) => ({ ...x, title: '', content: '' })); }, 'Texto agregado'); };
  const addQA = (e) => { e.preventDefault(); run(async () => { await api.post(`/bots/${botId}/sources/qa`, { question: f.question, answer: f.answer }); setF((x) => ({ ...x, question: '', answer: '' })); }, 'Pregunta agregada'); };
  const addUrl = (e) => { e.preventDefault(); run(async () => { await api.post(`/bots/${botId}/sources/url`, { url: f.url }); setF((x) => ({ ...x, url: '' })); }, 'Sitio importado'); };
  const upload = (file) => {
    if (!file) return;
    const fd = new FormData(); fd.append('file', file);
    run(() => api.post(`/bots/${botId}/sources/file`, fd), 'Archivo procesado');
  };
  const del = (s) => run(() => api.del(`/bots/${botId}/sources/${s.id}`), 'Fuente eliminada');

  return (
    <div className="stack">
      <div>
        <h2>Enseñale a tu chatbot</h2>
        <p className="muted">Cargá la información de tu negocio. Activá “Responder sólo con mi información” en Comportamiento para que use el mensaje de respaldo cuando no encuentre datos relevantes. Probá las respuestas antes de publicarlo.</p>
      </div>

      <div className="seg" role="group" aria-label="Tipo de fuente">
        {Object.entries(KB).map(([k, label]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}><Icon name={ICONS[k]} />{label}</button>)}
      </div>

      <div className="mode" key={mode}>
        {mode === 'text' && (
          <form className="form" onSubmit={addText}>
            <label className="field">Título<input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej: Envíos y devoluciones" maxLength={120} /></label>
            <label className="field">Contenido<textarea className="tall" value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} placeholder="Pegá acá políticas, precios, horarios, descripción de productos…" required /></label>
            <div><button className="btn primary" disabled={busy || !f.content.trim()}>Agregar texto</button></div>
          </form>
        )}
        {mode === 'qa' && (
          <form className="form" onSubmit={addQA}>
            <label className="field">Pregunta<input type="text" value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} placeholder="¿Hacen envíos a todo el país?" required /></label>
            <label className="field">Respuesta<textarea value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })} placeholder="Sí, enviamos a todo el país por Correo Argentino en 3 a 7 días hábiles." required /></label>
            <div><button className="btn primary" disabled={busy}>Agregar pregunta</button></div>
          </form>
        )}
        {mode === 'url' && (
          <form className="form" onSubmit={addUrl}>
            <label className="field">Dirección de la página<small>Importamos el texto de esa página. Tiene que ser pública.</small>
              <input type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://mi-negocio.com/preguntas-frecuentes" required />
            </label>
            <div><button className="btn primary" disabled={busy}>{busy ? 'Importando…' : 'Importar página'}</button></div>
          </form>
        )}
        {mode === 'file' && (
          <div
            className={`drop ${over ? 'over' : ''}${busy ? ' busy' : ''}`} role="button" tabIndex={0}
            onClick={() => fileRef.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}
          >
            <span className="drop-ico"><Icon name="file" /></span>
            <b>{busy ? 'Procesando…' : 'Arrastrá un archivo o hacé clic para elegirlo'}</b>
            <p className="small">PDF, TXT, MD, CSV o HTML · hasta 8 MB</p>
            <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.csv,.json,.html,.htm" hidden onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} />
          </div>
        )}
      </div>

      <div>
        <h3 className="list-h">Fuentes cargadas {sources && <span className="count">{sources.length}</span>}</h3>
        {sources === null && <div className="skeleton sk-row" />}
        {sources?.length === 0 && <p className="muted">Todavía no cargaste nada. Sin fuentes, el chatbot sólo usa sus instrucciones generales.</p>}
        {sources?.length > 0 && (
          <div className="src-list">
            {sources.map((s) => (
              <div className="src-item" key={s.id}>
                <span className="src-ico"><Icon name={ICONS[s.type]} /></span>
                <div><b>{s.title}</b><small>{KB[s.type]} · {s.chars.toLocaleString('es-AR')} caracteres</small></div>
                <button className="btn ghost sm icon" onClick={() => del(s)} disabled={busy} aria-label={`Eliminar ${s.title}`}><Icon name="trash" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Comportamiento ---------------- */
function Behavior({ form, set, onDelete }) {
  const setSug = (i, v) => set({ suggestions: form.suggestions.map((s, j) => (j === i ? v : s)) });
  return (
    <div className="form">
      <div className="row2">
        <label className="field">Nombre<input type="text" value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} /></label>
        <label className="field">Idioma principal
          <select value={form.language} onChange={(e) => set({ language: e.target.value })}>
            {[...new Set([form.language, ...LANGS])].map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
      </div>
      <label className="field">Sobre tu negocio<small>Contexto general: qué hacés, para quién, tono de marca.</small>
        <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={600} />
      </label>
      <label className="field">Instrucciones<small>Cómo debe comportarse: personalidad, qué puede y qué no puede hacer.</small>
        <textarea className="tall" value={form.systemPrompt} onChange={(e) => set({ systemPrompt: e.target.value })} maxLength={4000} aria-describedby="behavior-count" />
        <small id="behavior-count" className="field-count">{form.systemPrompt.length.toLocaleString('es-AR')} / 4.000 caracteres</small>
      </label>
      <label className="field">Mensaje de bienvenida<input type="text" value={form.welcomeMessage} onChange={(e) => set({ welcomeMessage: e.target.value })} maxLength={300} /></label>
      <fieldset className="group">
        <legend>Preguntas sugeridas <span className="muted">(hasta 4)</span></legend>
        {form.suggestions.map((s, i) => <input key={i} type="text" value={s} onChange={(e) => setSug(i, e.target.value)} placeholder={`Sugerencia ${i + 1}`} maxLength={80} aria-label={`Sugerencia ${i + 1}`} />)}
      </fieldset>
      <label className="check">
        <input type="checkbox" checked={form.strictMode} onChange={(e) => set({ strictMode: e.target.checked })} />
        <span className="box" aria-hidden="true"><Icon name="check" /></span>
        <div><b>Responder sólo con mi información</b><span>Si no encuentra nada relevante en tus fuentes, responde el mensaje de abajo en vez de improvisar.</span></div>
      </label>
      <label className="field">Mensaje cuando no sabe<input type="text" value={form.fallbackMessage} onChange={(e) => set({ fallbackMessage: e.target.value })} maxLength={300} /></label>
      <label className="field">Creatividad: {Math.round(form.temperature * 100)}%<small>Más baja = respuestas más precisas y consistentes. Más alta = más variadas.</small>
        <input type="range" min="0" max="1" step="0.1" value={form.temperature} onChange={(e) => set({ temperature: Number(e.target.value) })} style={{ '--p': `${form.temperature * 100}%` }} />
      </label>
      <hr className="rule" />
      <div><button type="button" className="btn danger sm" onClick={onDelete}><Icon name="trash" />Eliminar este chatbot</button></div>
    </div>
  );
}

/* ---------------- Apariencia ---------------- */
function Look({ form, setLook }) {
  const a = form.appearance;
  return (
    <div className="form">
      <label className="field">Título del chat<small>Si lo dejás vacío se usa el nombre del chatbot.</small>
        <input type="text" value={a.title} onChange={(e) => setLook({ title: e.target.value })} maxLength={40} placeholder={form.name} />
      </label>
      <fieldset className="group">
        <legend>Color principal</legend>
        <div className="swatches">
          {SWATCHES.map((c) => <button key={c} type="button" className="sw" style={{ background: c }} aria-pressed={a.color.toLowerCase() === c} aria-label={`Color ${c}`} onClick={() => setLook({ color: c })} />)}
          <input type="color" className="sw-custom" value={a.color} onChange={(e) => setLook({ color: e.target.value })} aria-label="Color personalizado" />
        </div>
      </fieldset>
      <fieldset className="group">
        <legend>Ícono</legend>
        <div className="swatches">
          {AVATAR_KEYS.map((k) => (
            <button key={k} type="button" className="ico-pick" aria-pressed={a.avatar === k} aria-label={AVATAR_LABELS[k]} title={AVATAR_LABELS[k]} onClick={() => setLook({ avatar: k })}>
              <Icon name={k} />
            </button>
          ))}
        </div>
      </fieldset>
      <div className="row2">
        <fieldset className="group"><legend>Posición</legend>
          <div className="seg">{[['right', 'Derecha'], ['left', 'Izquierda']].map(([k, l]) => <button key={k} type="button" aria-pressed={a.position === k} onClick={() => setLook({ position: k })}>{l}</button>)}</div>
        </fieldset>
        <fieldset className="group"><legend>Tema</legend>
          <div className="seg">{[['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => <button key={k} type="button" aria-pressed={a.theme === k} onClick={() => setLook({ theme: k })}>{l}</button>)}</div>
        </fieldset>
      </div>
    </div>
  );
}

/* ---------------- Instalar ---------------- */
function Install({ id, publicUrl, configured, form, savedDomains, set }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [platform, setPlatform] = useState('html');
  const snippet = `<script src="${publicUrl}/widget.js" data-bot="${id}" defer></script>`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true); setTimeout(() => setCopied(false), 1800);
    } catch { toast('No se pudo copiar. Seleccionalo a mano.', 'err'); }
  };
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(publicUrl).hostname);
  const domainsChanged = form.allowedDomains !== (savedDomains || []).join('\n');
  const hasDomains = (savedDomains || []).length > 0;
  const addCurrent = () => {
    const domains = form.allowedDomains.split('\n').map((line) => line.trim()).filter(Boolean);
    const host = window.location.hostname;
    if (!domains.includes(host)) set({ allowedDomains: [...domains, host].join('\n') });
  };
  const platforms = { html: 'HTML', react: 'React / Vite', wordpress: 'WordPress', shopify: 'Shopify' };
  return (
    <div className="stack">
      <div>
        <h2>Instalá el chatbot en tu web</h2>
        <p className="muted">Autorizá tu sitio, guardá los cambios y copiá el código. Podés seguir probando en el editor antes de instalarlo.</p>
      </div>
      <ul className="install-checks" aria-label="Estado de la instalación">
        <li><Icon name={configured === true ? 'check' : 'info'} /><span>{configured === true ? 'IA real configurada. Probá una respuesta en la vista previa.' : 'Falta conectar un proveedor de IA real en el servidor.'}</span></li>
        <li><Icon name={hasDomains && !domainsChanged ? 'check' : 'info'} /><span>{domainsChanged ? 'Tenés cambios de dominios sin guardar.' : hasDomains ? 'Dominios autorizados guardados.' : 'Falta autorizar el dominio de tu web.'}</span></li>
        <li><Icon name={local ? 'info' : 'check'} /><span>{local ? 'Servidor local: la instalación sólo funciona en tu computadora.' : 'URL pública configurada. Verificá que sea accesible desde tu web.'}</span></li>
      </ul>
      <label className="field">Sitios permitidos<small>Agregá la dirección publicada de tu web, una por línea. Acepta dominios propios y sitios de Vercel, Cloudflare Pages, GitHub Pages u otro proveedor; puede tener cualquier extensión válida. También podés pegar la URL completa.</small>
        <textarea value={form.allowedDomains} onChange={(e) => set({ allowedDomains: e.target.value })} placeholder={'mi-tienda.vercel.app\nmi-web.pages.dev\nhttps://usuario.github.io/mi-proyecto/\nmi-negocio.com.ar'} spellCheck={false} autoCapitalize="none" aria-describedby="allowed-sites-help" />
        <small id="allowed-sites-help">Al guardar, usamos el dominio de la dirección y habilitamos sus subdominios. Las rutas como /mi-proyecto no limitan el acceso. Sin sitios guardados, el widget queda bloqueado.</small>
      </label>
      <div className="install-domain-action"><button type="button" className="btn" onClick={addCurrent}>Agregar este dominio</button><span className="muted small">Para probar acá: {window.location.hostname}. Después tocá “Guardar cambios”.</span></div>
      <hr className="rule" />
      <div><h3>Código de instalación</h3><p className="muted small">Elegí dónde vas a instalarlo. El código ya incluye el identificador de tu bot.</p></div>
      <div className="seg install-platforms" role="group" aria-label="Plataforma de instalación">
        {Object.entries(platforms).map(([key, label]) => <button type="button" key={key} aria-pressed={platform === key} onClick={() => setPlatform(key)}>{label}</button>)}
      </div>
      <div className="muted" aria-live="polite">
        {platform === 'html' && <p>Pegá esta línea una sola vez, antes de <code>&lt;/body&gt;</code> en el HTML de tu sitio.</p>}
        {platform === 'react' && <p>En Vite, abrí <code>index.html</code> de la raíz y pegá esta línea antes de <code>&lt;/body&gt;</code>. Se carga una sola vez aunque cambies de página. Este código va en el HTML, no dentro de un componente JSX.</p>}
        {platform === 'wordpress' && <p>En un plugin de inserción de código, agregá esta línea en el pie de página (Footer), para todo el sitio. Guardá y vaciá la caché si usás un plugin de caché.</p>}
        {platform === 'shopify' && <p>En Tienda online → Temas → Editar código, abrí <code>layout/theme.liquid</code> y pegá esta línea antes de <code>&lt;/body&gt;</code>. Guardá el tema.</p>}
      </div>
      <div className="code-wrap">
        <div className="code" tabIndex={0} aria-label="Código de instalación">{snippet}</div>
        <button className={`btn sm${copied ? ' ok' : ''}`} onClick={copy}><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copiado' : 'Copiar'}</button>
      </div>
      {local && <div className="banner">Estás en <code>localhost</code>: el código sólo funciona en tu computadora. Al publicar la app, definí <code>PUBLIC_URL</code> en el <code>.env</code> con tu dominio.</div>}
      <details className="panel where">
        <summary>¿Dónde lo pego?</summary>
        <ul className="muted">
          <li><b>HTML / React / Vite:</b> en <code>index.html</code>, antes de <code>&lt;/body&gt;</code>.</li>
          <li><b>WordPress:</b> plugin "Insert Headers and Footers" → sección Footer.</li>
          <li><b>Shopify:</b> Tienda online → Temas → Editar código → <code>theme.liquid</code>, antes de <code>&lt;/body&gt;</code>.</li>
          <li><b>Wix / Squarespace / Webflow:</b> Configuración → Código personalizado → pie de página.</li>
        </ul>
      </details>
      <p className="muted small">Al terminar, abrí tu sitio y probá una pregunta. Revisá el resultado en Conversaciones.</p>
    </div>
  );
}

/* ---------------- Conversaciones ---------------- */
function Stat({ value, label }) {
  const v = useCountUp(value);
  return <div className="stat"><b>{v.toLocaleString('es-AR')}</b>{label}</div>;
}

function Chats({ botId }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [stats, setStats] = useState(null);
  const [open, setOpen] = useState(null);

  const load = useCallback(() => {
    api.get(`/bots/${botId}/conversations`).then((r) => setData(r.conversations)).catch((e) => toast(e.message, 'err'));
    api.get(`/bots/${botId}/stats`).then(setStats).catch(() => {});
  }, [botId, toast]);
  useEffect(() => { load(); }, [load]);

  const max = useMemo(() => Math.max(1, ...(stats?.days || []).map((d) => d.messages)), [stats]);
  async function del(c) {
    if (!confirm('¿Eliminar esta conversación?')) return;
    try { await api.del(`/bots/${botId}/conversations/${c.id}`); setOpen(null); load(); } catch (e) { toast(e.message, 'err'); }
  }

  return (
    <div className="stack">
      {stats && (
        <div>
          <div className="stats"><Stat value={stats.conversations} label="conversaciones" /><Stat value={stats.messages} label="mensajes de visitantes" /></div>
          <p className="muted small bars-cap">Mensajes de los últimos 14 días</p>
          <div className="bars" role="img" aria-label="Mensajes por día, últimos 14 días">
            {stats.days.map((d, i) => <i key={d.date} title={`${d.date}: ${d.messages}`} style={{ height: `${Math.max(5, (d.messages / max) * 100)}%`, '--i': i }} />)}
          </div>
        </div>
      )}
      {data === null && <div className="skeleton sk-row" />}
      {data?.length === 0 && <p className="muted">Cuando tus visitantes empiecen a chatear, vas a ver las conversaciones acá. Las pruebas del editor no se guardan.</p>}
      <div>
        {data?.map((c) => (
          <div className="conv" key={c.id}>
            <button onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
              <span><b>{c.preview || 'Conversación'}</b></span>
              <span className="muted small">{c.count} msj · {new Date(c.updatedAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</span>
            </button>
            {open === c.id && (
              <div className="log">
                {c.messages.map((m, i) => <div key={i} className={`bub ${m.role === 'user' ? 'user' : 'bot'}`} style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>)}
                <div><button className="btn danger sm" onClick={() => del(c)}><Icon name="trash" />Eliminar conversación</button></div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
