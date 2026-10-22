import './iphone-mockup.css';

// Dimensions come from the supplied design reference; no external UI library is required.
const DEVICE_SPECS = {
  '15-pro': { w: 393, h: 852, radius: 56, bezel: 12, topSafe: 59, bottomSafe: 34 },
  plain: { w: 393, h: 852, radius: 32, bezel: 8, topSafe: 12, bottomSafe: 12 },
};
const PRESET_COLORS = { 'natural-titanium': '#a69a8a', 'space-black': '#1c1e22' };

function shade(hex, percent) {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!match) return hex;
  return `#${match.slice(1).map((value) => Math.max(0, Math.min(255, Math.round(parseInt(value, 16) * (1 + percent / 100)))).toString(16).padStart(2, '0')).join('')}`;
}

export function IPhoneMockup({
  model = '15-pro', color = 'natural-titanium', orientation = 'portrait', scale = 1,
  bezel, radius, shadow = true, screenBg = '#0c0c0d', wallpaper,
  wallpaperFit = 'cover', wallpaperPosition = 'center', showDynamicIsland = true,
  showNotch = false, safeArea = true, showHomeIndicator = true, innerShadow = true,
  className = '', style, children, 'aria-label': label = 'Demo interactiva dentro de un iPhone',
}) {
  const spec = DEVICE_SPECS[model] || DEVICE_SPECS['15-pro'];
  const landscape = orientation === 'landscape';
  const width = landscape ? spec.h : spec.w;
  const height = landscape ? spec.w : spec.h;
  const edge = Math.max(0, bezel ?? spec.bezel);
  const corner = Math.max(0, radius ?? spec.radius);
  const outerWidth = width + edge * 2;
  const outerHeight = height + edge * 2;
  const metal = PRESET_COLORS[color] || color;
  const frameShadow = typeof shadow === 'string' ? shadow : shadow ? '0 40px 90px -30px rgba(0,0,0,.85), 0 8px 24px -10px rgba(0,0,0,.7)' : 'none';
  const isPlain = model === 'plain';

  return <div className={`iphone-mockup ${className}`} role="group" aria-label={label} data-model={model} data-orientation={orientation} style={{
    '--ip-width': `${outerWidth * Math.max(.1, scale)}px`,
    '--ip-aspect': `${outerWidth} / ${outerHeight}`,
    '--ip-bezel': `${edge / outerWidth * 100}%`,
    '--ip-outer-radius': `${(corner + edge) / outerWidth * 100}% / ${(corner + edge) / outerHeight * 100}%`,
    '--ip-inner-radius': `${corner / width * 100}% / ${corner / height * 100}%`,
    '--ip-safe-top': safeArea ? `${(isPlain ? spec.topSafe : landscape ? 24 : spec.topSafe) / height * 100}%` : '0%',
    '--ip-safe-bottom': safeArea ? `${spec.bottomSafe / height * 100}%` : '0%',
    '--ip-metal': metal, '--ip-screen': screenBg,
    '--ip-frame': `linear-gradient(125deg, ${shade(metal, 22)}, ${metal} 35%, ${shade(metal, -30)} 72%, ${shade(metal, 6)})`,
    '--ip-shadow': frameShadow, ...style,
  }}>
    {!isPlain && <div className="ip-buttons" aria-hidden="true"><i /><i /><i /><i /></div>}
    <div className="ip-frame"><div className={`ip-screen${innerShadow ? ' ip-inset' : ''}`}>
      {wallpaper && <div className="ip-wallpaper" aria-hidden="true" style={{ backgroundImage: `url(${JSON.stringify(wallpaper)})`, backgroundSize: wallpaperFit === 'fill' ? '100% 100%' : wallpaperFit, backgroundPosition: wallpaperPosition }} />}
      {!isPlain && safeArea && !landscape && <div className="ip-status-bar" aria-hidden="true"><span>9:41</span><svg viewBox="0 0 56 14" fill="none"><path d="M2 12V9m4 3V6m4 6V3m4 9V1" stroke="currentColor" strokeWidth="2" /><path d="M20 5c4-4 9-4 13 0M23 8c2-2 5-2 7 0m-4.5 3h2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /><rect x="38" y="2" width="14" height="10" rx="2" stroke="currentColor" /><path d="M41 5h8v4h-8zM54 5v4" stroke="currentColor" strokeWidth="2" /></svg></div>}
      {!isPlain && (showNotch ? <div className="ip-notch" aria-hidden="true" /> : showDynamicIsland && <div className="ip-island" aria-hidden="true"><i /></div>)}
      <div className="ip-content">{children}</div>
      {!isPlain && showHomeIndicator && <div className="ip-home" aria-hidden="true" />}
    </div></div>
  </div>;
}

export default IPhoneMockup;
