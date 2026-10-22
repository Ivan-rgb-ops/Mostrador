import { createContext, useContext, useState, useCallback, useRef } from 'react';
import Icon from './Icon.jsx';

const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const n = useRef(0);
  const toast = useCallback((text, kind = 'ok') => {
    const id = ++n.current;
    setItems((x) => [...x, { id, text, kind }]);
    setTimeout(() => setItems((x) => x.map((i) => (i.id === id ? { ...i, leaving: true } : i))), 3400);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3800);
  }, []);
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} className={`toast ${i.kind}${i.leaving ? ' out' : ''}`}>
            <Icon name={i.kind === 'err' ? 'close' : 'check'} />{i.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
