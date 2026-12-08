// Server-side rendering entry: the Node server calls these functions and sends the HTML they return.
// React runs on the server here; the browser receives a finished page.

import { renderToStaticMarkup } from 'react-dom/server';
import { Header } from './Layout.jsx';
import HomePage from './HomePage.jsx';
import MonsterPage from './MonsterPage.jsx';
import { LoginPage, SignupPage } from './AuthPages.jsx';
import ErrorPage from './ErrorPage.jsx';

const PAGES = {
  home: HomePage,
  monster: MonsterPage,
  login: LoginPage,
  signup: SignupPage,
  error: ErrorPage,
};

export function renderPage(name, props) {
  const Page = PAGES[name];
  return `<!DOCTYPE html>${renderToStaticMarkup(<Page {...props} />)}`;
}

/** Only the header — inserted into the React bestiary page (the rest of it is rendered in the browser). */
export function renderHeader(props) {
  return renderToStaticMarkup(<Header {...props} />);
}
