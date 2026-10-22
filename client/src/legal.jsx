import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';

export const LEGAL_VERSION = '2026-10-22';
const defaults = { version: LEGAL_VERSION, operatorName: '', address: '', taxId: '', email: '', hostRegion: '', draft: true,
  missing: [], trialResponses: 100, maxBots: 10, requestsAvailable: false, requestsMonitored: false };
const Context = createContext({ ...defaults, loading: true, error: '' });
export const useLegal = () => useContext(Context);
export function LegalProvider({ children, offline = false }) {
  const [data, setData] = useState(defaults), [loading, setLoading] = useState(!offline), [error, setError] = useState('');
  useEffect(() => {
    if (offline) return;
    let active = true;
    api.get('/legal/config').then((result) => { if (active) setData(result); })
      .catch(() => { if (active) setError('No pudimos consultar los datos del responsable. Recargá la página para intentarlo nuevamente.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [offline]);
  return <Context.Provider value={{ ...data, loading, error }}>{children}</Context.Provider>;
}
