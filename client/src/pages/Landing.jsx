import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import SiteFooter from '../components/SiteFooter.jsx';
import IPhoneMockup from '../components/ui/iphone-mockup.jsx';
import { reducedMotion, useInView, useTypewriter } from '../hooks.js';
import { CHIPS, TAGS, getDemoReply } from './landing-demo.js';

function Arrow({ diagonal = false, className = '', ...props }) {
  return <svg width="20" height="20" className={`dl-arrow ${className}`.trim()} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false" {...props}>
    <path d={diagonal ? 'M5 19 19 5M5 5h14v14' : 'M4 12h16m-7-7 7 7-7 7'} />
  </svg>;
}

function MagneticLink({ children, className = '', href, to, ...props }) {
  const frame = useRef(null);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function reset(event) {
    cancelAnimationFrame(frame.current);
    event.currentTarget.style.removeProperty('transform');
  }
  function move(event) {
    if (event.pointerType !== 'mouse' || reducedMotion()) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left - rect.width / 2) * 0.08;
    const y = (event.clientY - rect.top - rect.height / 2) * 0.12;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    });
  }
  const shared = { ...props, className: `dl-button ${className}`, onPointerMove: move, onPointerLeave: reset, onBlur: reset };
  const content = <>{children}<Arrow diagonal /></>;
  return to ? <Link {...shared} to={to}>{content}</Link> : <a {...shared} href={href}>{content}</a>;
}

function Headline() {
  return <h1 id="landing-title" className="dl-headline">
    Un chatbot con IA<br /><span>para tu negocio.</span>
  </h1>;
}

const initialSources = Object.fromEntries(TAGS.map(({ id }) => [id, true]));
const initialLog = [
  { role: 'user', text: CHIPS[0] },
  { role: 'bot', n: 1, ...getDemoReply(CHIPS[0], initialSources) },
];

function Demo() {
  const [sources, setSources] = useState(initialSources);
  const sourcesRef = useRef(initialSources);
  const [log, setLog] = useState(initialLog);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const pending = useRef(false);
  const queuedExample = useRef(null);
  const count = useRef(1);
  const logEl = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    const el = logEl.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reducedMotion() ? 'instant' : 'smooth' });
  }, [log, typing]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function ask(question) {
    const message = question.trim().slice(0, 500);
    if (!message || pending.current) return;
    const sourcesAtSend = { ...sourcesRef.current };
    pending.current = true;
    setLog((items) => [...items.slice(-59), { role: 'user', text: message }]);
    setText('');
    setTyping(true);
    timer.current = setTimeout(() => {
      count.current += 1;
      const reply = getDemoReply(message, sourcesAtSend);
      setLog((items) => [...items, { role: 'bot', n: count.current, ...reply }]);
      pending.current = false;
      setTyping(false);
      const next = queuedExample.current;
      queuedExample.current = null;
      if (next && sourcesRef.current[next.id]) ask(next.question);
    }, 550);
  }

  function toggle(id) {
    const next = { ...sourcesRef.current, [id]: !sourcesRef.current[id] };
    sourcesRef.current = next;
    setSources(next);
    if (!next[id]) {
      if (queuedExample.current?.id === id) queuedExample.current = null;
      return;
    }
    const question = CHIPS[TAGS.findIndex((tag) => tag.id === id)];
    if (pending.current) queuedExample.current = { id, question };
    else ask(question);
  }

  function resetChat() {
    clearTimeout(timer.current);
    pending.current = false;
    queuedExample.current = null;
    count.current = 1;
    setTyping(false);
    setText('');
    setLog([{ role: 'user', text: CHIPS[0] }, { role: 'bot', n: 1, ...getDemoReply(CHIPS[0], sourcesRef.current) }]);
  }

  function sourceCard(tag) {
    return <article className="dl-source" data-on={sources[tag.id]} key={tag.id}>
            <div className="dl-source-top"><h3>{tag.title}</h3>
              <button type="button" className="dl-switch" role="switch" aria-checked={sources[tag.id]} aria-label={`Ficha ${tag.title}`} onClick={() => toggle(tag.id)}><span /></button>
            </div>
            <p>{tag.text}</p>
            <span className="dl-source-state">{sources[tag.id] ? 'El chatbot usa este dato' : 'Este dato está desactivado'}</span>
          </article>;
  }

  return <section className="dl-hero" aria-labelledby="landing-title">
    <div className="dl-container dl-hero-grid">
      <div className="dl-hero-copy">
        <Headline />
        <p className="dl-lede">Respondé las consultas de tus clientes con la información de tu negocio. Creá tu asistente, personalizalo y sumalo a tu web sin programar.</p>
        <div className="dl-hero-actions"><MagneticLink to="/register">Crear mi chatbot</MagneticLink><a className="dl-button dl-button-secondary" href="#demo">Probar la demo<Arrow /></a></div>
        <ul className="dl-hero-points"><li><Icon name="check" />Sin programar</li><li><Icon name="check" />Con tu información</li><li><Icon name="check" />A tu manera</li></ul>
        <details className="dl-knowledge" id="informacion-demo">
          <summary><Icon name="qa" /><span>Probá qué pasa al cambiar sus datos</span><Icon name="plus" /></summary>
          <div className="dl-knowledge-content">
            <div className="dl-panel-label"><h2>Información de la demo</h2><span>{Object.values(sources).filter(Boolean).length}/{TAGS.length} activas</span></div>
            <p className="dl-knowledge-hint">Al activar un dato, el chat lo prueba. Al desactivarlo, deja de usarlo.</p>
            <div className="dl-source-list">{['horarios', 'envios', 'precios', 'pagos', 'tortas'].map((id) => sourceCard(TAGS.find((tag) => tag.id === id)))}</div>
          </div>
        </details>
      </div>
      <div className="dl-device-column" id="demo" aria-labelledby="demo-title">
        <div className="dl-device-caption"><span className="dl-status-dot" /><h2 id="demo-title">Probá el chat. Está funcionando.</h2></div>
        <IPhoneMockup model="15-pro" color="#a7b6cd" scale={0.74} screenBg="#ffffff" shadow="0 28px 64px -28px rgba(31,65,130,.34)">
          <div className="dl-chat" role="group" aria-label="Chatbot de ejemplo">
        <header className="dl-chat-header">
          <span className="dl-avatar"><Icon name="bag" /></span>
          <div><h3>Panadería La Esquina</h3><p><span className="dl-status-dot" />Chatbot de ejemplo</p></div>
          <button className="dl-chat-reset" type="button" aria-label="Reiniciar conversación de ejemplo" onClick={resetChat}><Icon name="reset" /></button>
        </header>
        <div className="dl-chat-log" ref={logEl} role="log" aria-label="Conversación de prueba" aria-live="polite" aria-relevant="additions" tabIndex={0}>
          <div className="dl-log-intro">¡Hola! Soy el asistente de La Esquina.<br />¿En qué te puedo ayudar?</div>
          {log.map((message, i) => <div key={i} className={`dl-message dl-message-${message.role}${message.miss ? ' dl-message-miss' : ''}`}>
            {message.role === 'bot' && <span className="dl-message-label">Asistente de La Esquina</span>}
            <p>{message.text}</p>
            {message.role === 'bot' && <span className="dl-message-source">{message.miss ? 'Sin información en las fichas activas' : <><Icon name="check" /> Fuente: {message.tag}</>}</span>}
          </div>)}
          {typing && <div className="dl-typing" role="status"><span className="dl-typing-dot" /><span>Consultando las fichas…</span></div>}
        </div>
        <div className="dl-chat-tools">
          <div className="dl-chips" aria-label="Preguntas de ejemplo">{[0, 2, 4, 1, 3].map((index) => <button key={CHIPS[index]} type="button" onClick={() => ask(CHIPS[index])} disabled={typing}>{CHIPS[index]}<Arrow /></button>)}</div>
          <form className="dl-chat-form" onSubmit={(event) => { event.preventDefault(); ask(text); }}>
            <input type="text" value={text} maxLength={500} onChange={(event) => setText(event.target.value)} placeholder="Escribí tu pregunta…" aria-label="Pregunta de prueba" />
            <button type="submit" aria-label="Enviar pregunta" disabled={typing || !text.trim()}><Arrow /></button>
          </form>
        </div>
          </div>
        </IPhoneMockup>
        <p className="dl-device-note">Panadería ficticia · Demo con respuestas de ejemplo.</p>
      </div>
    </div>
  </section>;
}

const SNIPPET = '<script src="https://tu-dominio.com/widget.js" data-bot="a1b2c3" defer></script>';

function Install() {
  const [ref, seen] = useInView(0.25);
  const [typed, done] = useTypewriter(SNIPPET, seen, 16);
  return <section className="dl-install dl-container" id="como" aria-labelledby="install-title">
    <div className="dl-install-heading"><h2 id="install-title">De tu información<br />a tu web, en tres pasos.</h2><p>No necesitás saber programar. Armás el chatbot desde tu panel y lo probás antes de instalarlo.</p><MagneticLink to="/register">Empezar a crear</MagneticLink></div>
    <div className="dl-install-content">
      <ol className="dl-steps">
        <li><span className="dl-step-number" aria-hidden="true">1</span><div><h3>Cargá tu información</h3><p>Subí tus archivos, agregá tu web o escribí las respuestas que querés que conozca.</p></div></li>
        <li><span className="dl-step-number" aria-hidden="true">2</span><div><h3>Hacelo tuyo</h3><p>Elegí el color, el ícono y el mensaje de bienvenida. Probá las respuestas en vivo.</p></div></li>
        <li><span className="dl-step-number" aria-hidden="true">3</span><div><h3>Sumalo a tu web</h3><p>Copiá una línea de código en tu sitio. Tu chatbot queda listo para recibir consultas.</p></div></li>
      </ol>
      <div className="dl-code-block" ref={ref}>
        <div className="dl-code-bar"><span>tu-sitio.html</span><span>Instalación</span></div>
        <pre aria-label="Código de instalación de ejemplo"><code><span className="dl-code-comment">{'<!-- Antes de </body> -->'}</span>{'\n'}<span aria-hidden="true">{seen ? typed : SNIPPET}</span><span className="dl-sr-only">{SNIPPET}</span><span className="dl-code-caret" data-done={done || !seen} aria-hidden="true" /></code></pre>
        <div className="dl-code-result"><Icon name="check" /><span>Una línea para sumar el chat a tu sitio.</span></div>
      </div>
      <p className="dl-code-caption">Código de ejemplo. Tu panel genera la línea con tu dirección y el identificador de tu chatbot.</p>
    </div>
  </section>;
}

const SOURCES = [
  ['file', 'PDF y archivos', 'Catálogos, listas de precios, manuales.', 'PDF / TXT / CSV / MD'],
  ['link', 'Páginas web', 'Pegás la dirección y leemos el contenido por vos.', 'Páginas públicas'],
  ['text', 'Texto libre', 'Horarios, políticas, direcciones. Lo escribís una vez y listo.', 'Pegar y guardar'],
  ['qa', 'Preguntas y respuestas', 'La respuesta exacta a tus preguntas clave.', 'Respuesta textual'],
];

const QUESTIONS = [
  ['¿Necesito saber programar?', 'No. Creás el chatbot, cargás la información y elegís su apariencia desde el panel. Para mostrarlo en tu web solo tenés que pegar la línea de código que te damos.'],
  ['¿Qué información puedo cargar?', 'Podés agregar archivos, páginas web públicas, texto y preguntas con sus respuestas. Por ejemplo: horarios, formas de pago, políticas de envío o un catálogo.'],
  ['¿Qué pasa si no conoce una respuesta?', 'Podés activar el modo estricto para que el chatbot se limite a tus fuentes y avise cuando no tenga el dato. La demo de esta página muestra ese comportamiento con respuestas de ejemplo.'],
  ['¿Puedo cambiar cómo se ve?', 'Sí. Podés elegir el color, el ícono, la posición, el tema y el mensaje de bienvenida para que acompañe el estilo de tu negocio.'],
  ['¿Puedo ver qué preguntan mis clientes?', 'Sí. El panel guarda las conversaciones del chatbot y muestra estadísticas para que puedas revisar las consultas y mejorar tu información.'],
];

export default function Landing() {
  return <main className="blue-landing" id="contenido">
    <a className="dl-skip" href="#demo">Ir a la demo interactiva</a>
    <Demo />
    <section className="dl-benefits dl-container" aria-label="Qué podés hacer con Mostrador">
      <article><span className="dl-benefit-icon"><Icon name="qa" /></span><div><h2>Respondé las consultas de siempre</h2><p>Horarios, envíos, productos y formas de pago, a mano para tus clientes.</p></div></article>
      <article><span className="dl-benefit-icon"><Icon name="bag" /></span><div><h2>Mostrá tu propia identidad</h2><p>Un asistente con tu información y una apariencia que acompaña tu marca.</p></div></article>
      <article><span className="dl-benefit-icon"><Icon name="chat" /></span><div><h2>Conocé lo que te preguntan</h2><p>Revisá las conversaciones y mejorá las respuestas desde tu panel.</p></div></article>
    </section>
    <section className="dl-teach" id="funciones" aria-labelledby="teach-title"><div className="dl-container dl-teach-inner">
      <div className="dl-teach-heading"><h2 id="teach-title">Vos conocés tu negocio.<br /><span>Tu chatbot también puede.</span></h2><p>Enseñale con la información que ya tenés. No hace falta escribir todo de nuevo ni empezar de cero.</p><a className="dl-text-link" href="#como">Mirá cómo se crea<Arrow /></a></div>
      <ul className="dl-formats">{SOURCES.map(([icon, title, description, format]) => <li key={title}><Icon name={icon} /><div><h3>{title}</h3><p>{description}</p><span>{format}</span></div><Arrow diagonal /></li>)}</ul>
    </div></section>
    <Install />
    <section className="dl-faq dl-container" id="preguntas" aria-labelledby="faq-title">
      <div><h2 id="faq-title">¿Te quedó alguna duda?</h2><p>Lo que necesitás saber antes de crear tu primer chatbot.</p></div>
      <div className="dl-faq-list">{QUESTIONS.map(([question, answer]) => <details key={question}><summary>{question}<Icon name="plus" /></summary><p>{answer}</p></details>)}</div>
    </section>
    <section className="dl-closing dl-container" aria-labelledby="closing-title"><div className="dl-closing-panel">
      <div><h2 id="closing-title">Tu negocio, con alguien<br />más para responder.</h2><p>Empezá con la información que ya tenés. Lo demás lo armás desde tu panel.</p></div><MagneticLink to="/register">Crear mi chatbot</MagneticLink>
    </div></section>
    <SiteFooter />
  </main>;
}
