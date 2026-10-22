const LINKS = [['#funciones', 'Funciones'], ['#como', 'Cómo funciona'], ['#demo', 'Demo'], ['#preguntas', 'Preguntas frecuentes']];

export default function LandingNav({ children }) {
  return <>
    <nav className="landing-links" aria-label="Secciones de la página">{LINKS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}</nav>
    <details className="landing-mobile-nav">
      <summary aria-label="Abrir menú de secciones"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg></summary>
      <nav aria-label="Secciones en celular" onClick={(event) => { if (event.target.closest('a, button')) event.currentTarget.closest('details').open = false; }}>
        {LINKS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        {children && <div className="landing-mobile-actions">{children}</div>}
      </nav>
    </details>
  </>;
}
