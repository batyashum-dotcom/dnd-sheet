import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CharacterList } from './CharacterList';
import { CreateWizard } from './CreateWizard';
import { ConfirmHost } from './confirm';
import { useRoute } from './router';
import { Sheet } from './Sheet';
import { useSheet } from './store';

export function App() {
  return (
    <>
      <Routes />
      <ConfirmHost />
    </>
  );
}

function Routes() {
  const { t } = useTranslation();
  const route = useRoute();
  const { ready, init, current, open, close, error } = useSheet();

  useEffect(() => {
    void init();
  }, [init]);

  const sheetId = route.page === 'sheet' ? route.id : null;
  useEffect(() => {
    if (!ready) return;
    if (sheetId) void open(sheetId);
    else void close();
  }, [ready, sheetId, open, close]);

  if (!ready) return <main className="sheet"><p className="muted">{t('list.loading')}</p></main>;
  if (route.page === 'sheet') {
    if (current?.id === route.id) return <Sheet character={current} />;
    if (error) {
      return (
        <main className="sheet">
          <p className="frame error">{error}</p>
          <a href="#/">← {t('list.title')}</a>
        </main>
      );
    }
    return <main className="sheet"><p className="muted">{t('list.loading')}</p></main>;
  }
  if (route.page === 'new') return <CreateWizard />;
  return <CharacterList />;
}

