import '@fontsource-variable/inter';
import '@/styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { router, routes } from '@/app/router/router';
import { toast } from '@/components/ui/toast';
import { preloadOnIntent } from '@/lib/preload-routes';
import { recoverFromStaleDeploy } from '@/lib/stale-deploy';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root');

preloadOnIntent(routes);
recoverFromStaleDeploy(router, () =>
  toast.info('A new version is available', { id: 'new-version', action: { label: 'Reload', onClick: () => location.reload() } }),
);
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
