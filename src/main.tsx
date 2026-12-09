import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './ui/theme.css';
import { App } from './ui/App';

// После деплоя новый сервис-воркер сразу активируется и удаляет из кэша старые куски,
// а открытая страница ещё старая: её import() справочника получает 404 и SRD «грузится» вечно.
// Перезагружаем страницу — она возьмёт новую сборку. Не чаще раза в 10 с, чтобы офлайн не зациклиться.
window.addEventListener('vite:preloadError', (e) => {
  const KEY = 'chunkReloadAt';
  const last = Number(sessionStorage.getItem(KEY) ?? 0);
  if (Date.now() - last < 10_000) return;
  e.preventDefault();
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
