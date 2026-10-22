import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Icon, { Avatar, onColor } from '../components/Icon.jsx';
import { AccountSummary } from './AccountPages.jsx';

export default function Dashboard() {
  const [bots, setBots] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.get('/bots').then((r) => setBots(r.bots)).catch((e) => setErr(e.message)); }, []);

  return (
    <main className="wrap page">
      <div className="page-head">
        <div><h1>Mis chatbots</h1><p className="muted">Cada chatbot tiene su propio conocimiento y su propio script de instalación.</p></div>
        {bots?.length > 0 && <Link className="btn primary" to="/app/new"><Icon name="plus" />Crear chatbot</Link>}
      </div>
      <AccountSummary />
      {err && <div className="err">{err}</div>}
      {bots === null && !err && <div className="bot-list" aria-busy="true">{[0, 1].map((i) => <div key={i} className="bot-row skeleton" />)}</div>}
      {bots?.length === 0 && (
        <div className="empty">
          <div className="empty-art" aria-hidden="true"><Icon name="chat" /></div>
          <h2>Todavía no tenés chatbots</h2>
          <p>Creá el primero, enseñale sobre tu negocio y pegalo en tu web.</p>
          <Link className="btn primary lg" to="/app/new">Crear mi primer chatbot</Link>
        </div>
      )}
      {bots?.length > 0 && (
        <div className="bot-list">
          {bots.map((b, i) => (
            <Link key={b.id} to={`/app/bots/${b.id}`} className="bot-row" style={{ '--i': i }}>
              <div className="bot-av" style={{ background: b.appearance.color, color: onColor(b.appearance.color) }}><Avatar value={b.appearance.avatar} /></div>
              <div><h3>{b.name}</h3><p className="d">{b.description || 'Sin descripción'}</p></div>
              <div className="counts"><span><b>{b.sourcesCount}</b>fuentes</span><span><b>{b.conversationsCount}</b>chats</span></div>
              <span className="go" aria-hidden="true"><Icon name="back" style={{ transform: 'scaleX(-1)' }} /></span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
