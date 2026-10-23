import { Link } from 'react-router-dom';
import '../pages/LegalPages.css';

export default function SiteFooter() {
  return <footer className="site-footer"><div className="wrap">
    <div className="site-footer-main"><div><Link className="site-footer-brand" to="/">Mostrador</Link><p>Tu información, convertida en respuestas.</p></div>
      <nav aria-label="Información y ayuda"><Link to="/docs">Guía de uso</Link><Link to="/legal">Información legal</Link><Link to="/privacidad">Privacidad</Link><Link to="/terminos">Términos y condiciones</Link><Link to="/cookies">Cookies</Link><Link to="/uso-de-ia">Uso de IA</Link><Link to="/contact">Contacto</Link></nav>
    </div>
    <div className="site-footer-bottom"><span>© {new Date().getFullYear()} Mostrador. Todos los derechos reservados sobre el contenido propio.</span><Link to="/datos">Solicitudes sobre tus datos</Link></div>
  </div></footer>;
}
