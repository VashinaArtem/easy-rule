import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router';
import { Lobby } from './Lobby';
import { HallPage } from './HallPage';
import { ExhibitPage } from './ExhibitPage';
import { NotFound } from './NotFound';
import { useT } from '../i18n/lang';
import { S } from '../i18n/strings';

function Root() {
  const t = useT();
  return (
    <>
      <a className="skip-link" href="#content">
        {t(S.skip)}
      </a>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

export const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: '/', element: <Lobby /> },
      { path: '/hall/:hallId', element: <HallPage /> },
      { path: '/work/:workId', element: <ExhibitPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
