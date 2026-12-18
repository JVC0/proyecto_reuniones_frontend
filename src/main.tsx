import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App';
import { applyTheme, getStoredTheme } from './lib/shared/theme';
import { focusFirstErrorOnSubmit } from './lib/shared/focusFirstError';

applyTheme(getStoredTheme());

focusFirstErrorOnSubmit();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
