import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth.jsx';
import { LegalProvider } from './legal.jsx';
import { ToastProvider } from './components/Toast.jsx';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource/young-serif/latin-400.css';
import '@fontsource/young-serif/latin-ext-400.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import './styles.css';
import './pages/Landing.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <ToastProvider>
      <AuthProvider>
        <LegalProvider><App /></LegalProvider>
      </AuthProvider>
    </ToastProvider>
  </BrowserRouter>
);
