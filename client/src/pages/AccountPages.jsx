import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { PublicContactPage } from './LegalPages.jsx';

const number = (value) => Number(value).toLocaleString('es-AR');
const date = (value) => new Date(value).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });

export function AccountSummary() {
  const [usage, setUsage] = useState(null), [error, setError] = useState('');
  useEffect(() => { api.get('/account/usage').then(setUsage).catch((e) => setError(e.message)); }, []);
  if (error) return <p className="err" role="alert">{error}</p>;
  if (!usage) return <p className="muted" role="status">Consultando saldo…</p>;
  return <section className="account-summary" aria-label="Saldo de la cuenta">
    <div><span className="muted small">Respuestas disponibles</span><strong>{number(usage.balance)}</strong><span className="small">{number(usage.used)} usadas · {number(usage.reserved)} en proceso</span></div>
    <div><b>Cuenta de prueba</b><p className="muted small">{number(usage.granted)} respuestas otorgadas · {usage.bots} de {usage.maxBots} bots. El saldo inicial se entrega una sola vez. Sin cobros ni renovación automática.</p><Link to="/app/usage">Ver consumo y condiciones</Link></div>
  </section>;
}

export function UsagePage() {
  return <main className="wrap page narrow"><h1>Consumo</h1><p className="muted page-intro">Un saldo compartido por todos los bots de tu cuenta.</p><div className="stack">
    <AccountSummary />
    <section className="stack"><h2>Cómo se cuentan las respuestas</h2><ul className="plain-list"><li>Una respuesta generada por IA descuenta una unidad, tanto en el editor como en tu web.</li><li>Si el proveedor falla, la reserva vuelve al saldo.</li><li>El saludo, las respuestas de respaldo sin IA y la demo simulada no consumen unidades.</li><li>Cuando el saldo llega a cero, se detienen las nuevas respuestas de IA. Tus bots y archivos se conservan.</li></ul><p className="muted">Las unidades de Mostrador son respuestas, no tokens del proveedor. Una respuesta larga puede tener un costo mayor para la plataforma.</p></section>
    <div className="account-actions"><Link className="btn" to="/app/movements">Ver movimientos</Link><Link className="btn primary" to="/app/contact">Consultar por más respuestas</Link></div>
    <p className="muted small">Los planes pagos todavía no están habilitados. No hay compras ni cargos desde esta aplicación.</p>
  </div></main>;
}

export function MovementsPage() {
  const [page, setPage] = useState(1), [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => { let active = true; setData(null); setError(''); api.get(`/account/movements?page=${page}`).then((r) => { if (active) setData(r); }).catch((e) => { if (active) setError(e.message); }); return () => { active = false; }; }, [page]);
  return <main className="wrap page"><div className="page-head"><div><h1>Movimientos</h1><p className="muted">Saldo inicial, respuestas y devoluciones de tu cuenta.</p></div><Link className="btn" to="/app/usage">Ver saldo</Link></div>
    {error && <p className="err" role="alert">{error}</p>}{!data && !error && <p role="status">Cargando movimientos…</p>}
    {data && <><div className="table-scroll" tabIndex={0} role="region" aria-label="Historial de movimientos"><table className="account-table"><thead><tr><th>Fecha</th><th>Detalle</th><th>Estado</th><th>Respuestas</th><th>Saldo</th></tr></thead><tbody>{data.movements.map((m) => <tr key={m.id}><td>{date(m.createdAt)}</td><td><b>{m.description}</b>{m.botName && <small>{m.botName} · {m.channel === 'widget' ? 'Sitio web' : 'Editor'}</small>}</td><td>{m.status === 'pending' ? 'En proceso' : m.status === 'cancelled' ? 'Cancelada' : 'Completado'}</td><td className="numeric">{m.amount > 0 ? '+' : ''}{number(m.amount)}</td><td className="numeric">{number(m.balanceAfter)}</td></tr>)}</tbody></table>{!data.movements.length && <p className="empty-note">Todavía no hay movimientos.</p>}</div><div className="pagination"><button className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</button><span>Página {page} de {data.pages}</span><button className="btn" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Siguiente</button></div></>}
  </main>;
}

export function ContactPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState(''), [message, setMessage] = useState('');
  const load = useCallback(() => api.get('/account/contact').then(setData).catch((e) => setError(e.message)), []);
  useEffect(() => { if (user) load(); }, [user, load]);
  async function submit(e) { e.preventDefault(); setBusy(true); setError(''); setNotice(''); try { const { ticket } = await api.post('/account/contact', { subject, message }); setSubject(''); setMessage(''); setNotice(`Consulta guardada. Referencia: ${ticket.id}. Podés revisar su estado abajo.`); await load(); } catch (e2) { setError(e2.message); } finally { setBusy(false); } }
  if (!user) return <PublicContactPage />;
  return <main className="wrap page narrow"><h1>Contacto y soporte</h1><p className="muted page-intro">Dejá una consulta sobre tu cuenta, tus bots o las respuestas disponibles.</p><div className="stack">
    <p className="support-public-contact">Para acceder, corregir o eliminar tus datos, usá <Link to="/datos">el formulario de privacidad</Link>. También podés <Link to="/baja">solicitar la baja de tu cuenta</Link>.</p>
    {data?.email && <a href={`mailto:${data.email}`}>{data.email}</a>}
    {data?.website && <a href={data.website} target="_blank" rel="noopener noreferrer">Web de contacto</a>}
    {error && <p className="err" role="alert">{error}</p>}{notice && <p className="banner" role="status">{notice}</p>}
    <form className="form" onSubmit={submit}><label className="field">Asunto<input value={subject} onChange={(e) => setSubject(e.target.value)} required maxLength={120} /></label><label className="field">Tu consulta<small>No incluyas contraseñas, claves de API ni información privada de tus clientes.</small><textarea value={message} onChange={(e) => setMessage(e.target.value)} required minLength={10} maxLength={4000} className="tall" /></label><div><button className="btn primary" disabled={busy}>{busy ? 'Guardando…' : 'Enviar consulta'}</button></div><p className="muted small">La consulta se registra en soporte de Mostrador. Esta versión no envía notificaciones por correo.</p></form>
    <section className="stack"><h2>Mis consultas</h2>{data?.tickets.length === 0 && <p className="muted">Todavía no dejaste consultas.</p>}{data?.tickets.map((t) => <article className="support-ticket" key={t.id}><div><h3>{t.subject}</h3><span className="muted small">{date(t.createdAt)} · {t.status === 'open' ? 'Abierta' : 'Respondida'}</span></div><p>{t.message}</p>{t.replies.map((reply, i) => <div className="support-reply" key={i}><b>Respuesta de soporte</b><p>{reply.message}</p><small>{date(reply.createdAt)}</small></div>)}</article>)}</section>
    {data?.isAdmin && <SupportAdmin />}
  </div></main>;
}

function SupportAdmin() {
  const [tickets, setTickets] = useState(null), [message, setMessage] = useState(''), [selected, setSelected] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [userId, setUserId] = useState(''), [responses, setResponses] = useState('100'), [reason, setReason] = useState(''), [reference, setReference] = useState(() => crypto.randomUUID());
  const load = async () => { try { setTickets((await api.get('/account/admin/tickets')).tickets); } catch (e) { setError(e.message); } };
  async function reply(e) { e.preventDefault(); setBusy(true); setError(''); try { await api.post(`/account/admin/tickets/${selected}/reply`, { message }); setMessage(''); setSelected(''); await load(); } catch (e2) { setError(e2.message); } finally { setBusy(false); } }
  async function grant(e) { e.preventDefault(); setBusy(true); setError(''); try { const result = await api.post('/account/admin/grants', { userId, responses: Number(responses), reason, reference }); setError(result.applied ? 'Respuestas acreditadas.' : 'Esta acreditación ya se había aplicado.'); setReference(crypto.randomUUID()); } catch (e2) { setError(e2.message); } finally { setBusy(false); } }
  return <section className="stack"><hr className="rule" /><h2>Administración de soporte</h2><button className="btn" onClick={load} disabled={busy}>Cargar consultas recibidas</button>{error && <p className="banner" role="status">{error}</p>}{tickets?.map((t) => <article className="support-ticket" key={t.id}><h3>{t.subject}</h3><p>{t.message}</p><small className="muted">{t.status === 'open' ? 'Abierta' : 'Respondida'} · {t.userId ? `Usuario: ${t.userId}` : 'Solicitud sin sesión'} · Referencia: {t.id}</small>{t.contactEmail && <p className="support-public-contact"><b>{t.contactName || 'Contacto'}</b>: <a href={`mailto:${t.contactEmail}`}>{t.contactEmail}</a><br />{t.contactVerified ? 'Correo de una sesión autenticada.' : 'Identidad pendiente de verificar. No borres ni entregues datos por coincidencia de correo.'}<br />Motivo: {t.kind} · <strong>Responder por correo es una gestión manual.</strong> Guardar una respuesta aquí no envía un email.</p>}<div className="account-actions"><button className="btn" onClick={() => { setSelected(t.id); setMessage(''); }}>Responder o registrar gestión</button>{t.userId && <button className="btn" onClick={() => setUserId(t.userId)}>Seleccionar para acreditar saldo</button>}</div>{selected === t.id && <form className="form" onSubmit={reply}><label className="field">Respuesta o gestión realizada<textarea value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={4000} /></label><button className="btn primary" disabled={busy}>Guardar en soporte</button></form>}</article>)}<form className="form" onSubmit={grant}><h3>Acreditar respuestas manualmente</h3><label className="field">ID del usuario<input value={userId} onChange={(e) => setUserId(e.target.value)} required /></label><label className="field">Cantidad<input type="number" min="1" max="100000" value={responses} onChange={(e) => setResponses(e.target.value)} required /></label><label className="field">Motivo<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} required /></label><button className="btn primary" disabled={busy}>Acreditar sin cobrar</button><p className="muted small">Registra una acreditación manual. No procesa un pago.</p></form></section>;
}
