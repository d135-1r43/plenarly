import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/source-sans-3/wght.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createRoutesFromElements, Route, RouterProvider } from 'react-router-dom';
import { resume } from './api';
import Account from './pages/Account';
import Attend from './pages/Attend';
import Decks from './pages/Decks';
import Editor from './pages/Editor';
import Home from './pages/Home';
import Join from './pages/Join';
import { Imprint, Privacy } from './pages/Legal';
import Present from './pages/Present';
import Report from './pages/Report';
import Sessions from './pages/Sessions';

// Before the router reads the address
resume();

const router = createBrowserRouter(createRoutesFromElements(
  <>
    <Route path="/join" element={<Join />} />
    <Route path="/s/:code" element={<Attend />} />
    <Route path="/decks" element={<Decks />} />
    <Route path="/decks/:id" element={<Editor />} />
    <Route path="/present/:id" element={<Present />} />
    <Route path="/sessions" element={<Sessions />} />
    <Route path="/sessions/:id" element={<Report />} />
    <Route path="/account" element={<Account />} />
    <Route path="/impressum" element={<Imprint />} />
    <Route path="/datenschutz" element={<Privacy />} />
    {import.meta.env.DEV && <Route path="/demo/:kind" lazy={async () => ({ Component: (await import('./pages/Demo')).default })} />}
    <Route path="*" element={<Home />} />
  </>,
));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
