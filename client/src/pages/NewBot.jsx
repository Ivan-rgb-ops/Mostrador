import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';

const TEMPLATES = [
  { id: 'support', title: 'Atención al cliente', desc: 'Resuelve dudas y deriva a una persona cuando hace falta.', avatar: 'headset',
    systemPrompt: 'Sos amable, paciente y resolutivo. Respondé dudas sobre productos, envíos, pagos y devoluciones. Si el cliente está molesto, pedí disculpas brevemente y ofrecé una solución concreta.',
    welcomeMessage: '¡Hola! Soy el asistente virtual. ¿En qué te puedo ayudar?', suggestions: ['¿Cuáles son los horarios?', '¿Cómo hago un reclamo?'] },
  { id: 'sales', title: 'Ventas', desc: 'Recomienda productos y acompaña hasta la compra.', avatar: 'bag',
    systemPrompt: 'Sos un vendedor cordial, no insistente. Preguntá qué busca la persona, recomendá hasta 3 productos y explicá el beneficio principal de cada uno. Cerrá invitando a comprar o a pedir un presupuesto.',
    welcomeMessage: '¡Hola! Contame qué estás buscando y te recomiendo lo mejor.', suggestions: ['¿Qué me recomendás?', '¿Hacen envíos?'] },
  { id: 'faq', title: 'Preguntas frecuentes', desc: 'Contesta sólo con lo que cargues. Si no sabe, lo dice.', avatar: 'bulb', strict: true,
    systemPrompt: 'Respondé únicamente con la información provista. Si no la tenés, decilo con honestidad.',
    welcomeMessage: '¡Hola! Preguntame lo que quieras saber.', suggestions: [] },
  { id: 'blank', title: 'En blanco', desc: 'Armalo desde cero con tus propias instrucciones.', avatar: 'chat',
    systemPrompt: '', welcomeMessage: '¡Hola! ¿En qué te puedo ayudar?', suggestions: [] },
];

export default function NewBot() {
  const nav = useNavigate();
  const [tpl, setTpl] = useState(TEMPLATES[0]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState(TEMPLATES[0].systemPrompt);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [provider, setProvider] = useState(null);
  useEffect(() => { api.get('/bots/providers/status').then(setProvider).catch(() => {}); }, []);

  async function create(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const { bot } = await api.post('/bots', {
        name: name.trim() || 'Mi chatbot', description, systemPrompt: instructions, welcomeMessage: tpl.welcomeMessage,
        suggestions: tpl.suggestions, strictMode: !!tpl.strict, appearance: { avatar: tpl.avatar },
      });
      nav(`/app/bots/${bot.id}?tab=knowledge`);
    } catch (e2) { setErr(e2.message); setBusy(false); }
  }

  return (
    <main className="wrap page narrow">
      <Link to="/app" className="back"><Icon name="back" />Mis chatbots</Link>
      <h1 className="big">Crear un chatbot</h1>
      {provider && <p className="banner">IA de la plataforma: <b>{provider.provider === 'mock' ? 'Demo simulada' : `${provider.provider} · ${provider.model}`}</b>. {provider.generative ? 'Las respuestas de IA usan el saldo de tu cuenta.' : 'Las respuestas de IA real están pendientes de activar.'} No necesitás cargar una clave para crear tu bot.</p>}
      <form className="form" onSubmit={create}>
        {err && <div className="err" role="alert">{err}</div>}
        <fieldset className="group">
          <legend>Plantilla</legend>
          <div className="tpls">
            {TEMPLATES.map((t) => (
              <button type="button" key={t.id} className="tpl" aria-pressed={tpl.id === t.id} onClick={() => {
                if (t.id === tpl.id) return;
                if (instructions !== tpl.systemPrompt && !window.confirm('Cambiar de plantilla reemplaza tus instrucciones. ¿Querés continuar?')) return;
                setTpl(t); setInstructions(t.systemPrompt);
              }}>
                <span className="tpl-ico"><Icon name={t.avatar} /></span>
                <b>{t.title}</b><span>{t.desc}</span>
              </button>
            ))}
          </div>
        </fieldset>
        <label className="field">Nombre del chatbot<input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Asistente de la panadería" maxLength={60} /></label>
        <label className="field">¿De qué trata tu negocio?<small>Una o dos frases. Ayuda al chatbot a entender el contexto.</small>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ej: Panadería de barrio con reparto en el día y tortas por encargo." maxLength={600} />
        </label>
        <label className="field">¿Cómo querés que responda?<small>La plantilla te da un punto de partida. Ajustá el tono, los temas que puede tratar y cuándo debe derivar a una persona.</small>
          <textarea className="tall" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={4000} placeholder="Ej: Respondé de forma breve y amable. No prometas descuentos ni confirmes pedidos." aria-describedby="instructions-count" />
          <small id="instructions-count" className="field-count">{instructions.length.toLocaleString('es-AR')} / 4.000 caracteres</small>
        </label>
        <p className="muted small">Después vas a poder cargar archivos, probar las respuestas, elegir los colores y autorizar tu web.</p>
        <div><button className="btn primary lg" disabled={busy}>{busy ? 'Creando…' : 'Crear chatbot'}</button></div>
      </form>
    </main>
  );
}
