import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import guide from '../../public/guia-mostrador.md?raw';
import './DocsPage.css';

const sections = guide.split(/^## /m).slice(1).map((part, index) => {
  const [title, ...body] = part.trim().split('\n');
  return { id: `capitulo-${index + 1}`, title, text: body.join('\n').trim() };
});
const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function Content({ text }) {
  return text.split(/(```[\s\S]*?```)/g).map((chunk, i) => chunk.startsWith('```')
    ? <pre key={i}><code>{chunk.replace(/^```[^\n]*\n/, '').replace(/```$/, '').trim()}</code></pre>
    : chunk.trim().split(/\n\n+/).filter(Boolean).map((block, j) => /^\d+\. /.test(block)
      ? <ol key={`${i}-${j}`}>{block.split('\n').map((line, k) => <li key={k}>{line.replace(/^\d+\. /, '')}</li>)}</ol>
      : <p key={`${i}-${j}`}>{block}</p>));
}

export default function DocsPage() {
  const [query, setQuery] = useState('');
  const visible = useMemo(() => sections.filter((s) => normalize(s.title + ' ' + s.text).includes(normalize(query.trim()))), [query]);
  return <main className="wrap docs-page">
    <header className="docs-heading"><p className="docs-eyebrow">CENTRO DE AYUDA</p><h1>Guía de Mostrador</h1><p>De tu primera cuenta al chatbot en tu web. Instrucciones para la versión de prueba.</p>
      <div className="docs-actions"><a className="btn primary" href="/guia-mostrador.md" download>Descargar guía</a><button className="btn ghost" onClick={() => window.print()}>Imprimir / guardar PDF</button><Link to="/app">Ir a mis chatbots →</Link></div>
      <label className="docs-search">Buscar en la guía<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej.: instalar, cuotas, archivos, MCP…" /></label>
      <p className="muted small" role="status">{visible.length} de {sections.length} capítulos · Actualizada el 23 de octubre de 2026</p>
    </header>
    <div className="docs-layout"><nav className="docs-index" aria-label="Capítulos de la guía">{visible.map((s) => <a href={`#${s.id}`} key={s.id}>{s.title}</a>)}</nav>
      <div className="docs-content">{visible.length ? visible.map((s) => <section id={s.id} key={s.id}><h2>{s.title}</h2><Content text={s.text} /></section>) : <p>No encontramos capítulos con esa búsqueda. Probá otra palabra o borrá el filtro.</p>}<p className="docs-help">¿Necesitás una mano? <Link to="/contact">Contactanos</Link>.</p></div>
    </div>
  </main>;
}
