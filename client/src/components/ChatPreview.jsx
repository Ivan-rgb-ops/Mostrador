import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Avatar, onColor } from './Icon.jsx';
import Icon from './Icon.jsx';
import { Link } from 'react-router-dom';
import IPhoneMockup from './ui/iphone-mockup.jsx';
import './ChatPreview.css';

export default function ChatPreview({ bot }) {
  const a = bot.appearance || {};
  const dark = a.theme === 'dark';
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef(null);
  useEffect(() => { const el = log.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);

  const vars = {
    '--pv-c': a.color || '#2646d6', '--pv-on': onColor(a.color || '#2646d6'), '--pv-bg': dark ? '#141726' : '#ffffff', '--pv-fg': dark ? '#eceef7' : '#11162a',
    '--pv-soft': dark ? '#232739' : '#eef0f5', '--pv-line': dark ? '#2f344a' : '#dfe2ea',
  };

  async function ask(q) {
    const message = q.trim();
    if (!message || busy) return;
    const history = msgs.filter((m) => !m.error);
    setMsgs([...msgs, { role: 'user', content: message }]);
    setText(''); setBusy(true);
    try {
      const draft = { name: bot.name, description: bot.description, systemPrompt: bot.systemPrompt, strictMode: bot.strictMode, fallbackMessage: bot.fallbackMessage, temperature: bot.temperature, language: bot.language };
      const r = await api.post(`/bots/${bot.id}/test-chat`, { message, history, draft });
      setMsgs((m) => [...m, { role: 'assistant', content: r.reply }]);
    } catch (e) { setMsgs((m) => [...m, { role: 'assistant', content: e.message, error: true }]); }
    setBusy(false);
  }

  return (
    <div className="pv-wrap pv-device-preview" style={vars}>
      <IPhoneMockup className="pv-phone" color="#a7b6cd" scale={0.8} screenBg={dark ? '#141726' : '#ffffff'} shadow="0 28px 64px -28px rgba(31,65,130,.34)" aria-label="Vista previa interactiva de tu chatbot en un celular">
      <div className="pv" data-pos={a.position}>
        <header>
          <div className="av"><Avatar value={a.avatar || 'chat'} /></div>
          <div><b>{a.title || bot.name}</b><small>Asistente con IA</small></div>
          <button type="button" onClick={() => setMsgs([])} aria-label="Reiniciar conversación" title="Reiniciar"><Icon name="reset" /></button>
        </header>
        <div className="msgs" ref={log} aria-live="polite">
          <div className="bub bot">{bot.welcomeMessage}</div>
          {msgs.map((m, i) => <div key={i} className={`bub ${m.role === 'user' ? 'user' : 'bot'}${m.error ? ' error' : ''}`} style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>)}
          {busy && <div className="bub bot"><span className="typing"><i /><i /><i /></span></div>}
        </div>
        {!msgs.length && bot.suggestions?.length > 0 && <div className="sug">{bot.suggestions.map((s) => <button key={s} type="button" onClick={() => ask(s)}>{s}</button>)}</div>}
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Probá tu chatbot…" aria-label="Mensaje de prueba" />
          <button disabled={busy || !text.trim()} aria-label="Enviar"><Icon name="send" /></button>
        </form>
      </div>
      </IPhoneMockup>
      <p className="pv-cap">La IA puede equivocarse. No compartas datos sensibles. Las pruebas no quedan en tus conversaciones; cada respuesta de IA usa una unidad de tu saldo. <Link to="/privacidad">Privacidad</Link>.</p>
    </div>
  );
}
