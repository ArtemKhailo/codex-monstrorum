// Page frame shared by every server-rendered page: <head>, header, footer.

export function Header({ user, theme, current, path = '/' }) {
  const next = current === 'login' || current === 'signup' ? '/' : path;
  return (
    <header className="site-header" id="top">
      <div className="site-header__inner">
        <a className="brand" href="/">
          <img className="brand__emblem" src="/images/emblem.webp" alt="" width="44" height="44" />
          <span className="brand__name">Codex Monstrorum</span>
        </a>
        <nav className="main-nav" aria-label="Main">
          <ul>
            <li><a href="/bestiary.html" aria-current={current === 'bestiary' ? 'page' : undefined}>Bestiary</a></li>
            <li><a href="#" aria-disabled="true" title="Coming in a later lab">Workshop</a></li>
            <li><a href="#" aria-disabled="true" title="Coming in a later lab">Characters</a></li>
            <li><a href="#" aria-disabled="true" title="Coming in a later lab">Guide</a></li>
          </ul>
        </nav>
        <div className="site-header__actions">
          <label className="theme-toggle" title="Night theme">
            {/* checked or not is decided by the server: theme cookie or the time of day */}
            <input type="checkbox" id="theme-toggle" role="switch" defaultChecked={theme.name === 'night'} />
            <span className="theme-toggle__icon" aria-hidden="true">☾</span>
            <span className="visually-hidden">Night theme</span>
          </label>
          {user ? (
            <div className="user-menu">
              <span className="user-menu__name" title={`Logged in as ${user.username}`}>
                <span aria-hidden="true">⚔ </span>{user.username}
              </span>
              <form className="user-menu__logout" method="post" action="/logout">
                <input type="hidden" name="next" value={next} />
                <button className="button button--small button--ghost" type="submit">Log out</button>
              </form>
            </div>
          ) : (
            <a
              className="button button--small"
              href={current === 'login' ? '/login.html' : `/login.html?next=${encodeURIComponent(next)}`}
              aria-current={current === 'login' ? 'page' : undefined}
            >
              Log in
            </a>
          )}
        </div>
      </div>
    </header>
  );
}

function Footer({ theme }) {
  const why = theme.reason === 'cookie'
    ? 'your choice, remembered in a cookie'
    : `chosen by the server clock: it is ${theme.time} now`;
  return (
    <footer className="site-footer">
      <p><a href="#" aria-disabled="true">About</a> · Data source: <a href="https://www.dnd5eapi.co" rel="external">D&amp;D 5e API</a> · <a href="#" aria-disabled="true">Contact</a></p>
      <p className="site-footer__theme">{theme.name === 'night' ? 'Night' : 'Day'} design — {why}.</p>
      <p className="site-footer__legal">This site includes material from the System Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC BY 4.0.</p>
    </footer>
  );
}

export default function Layout({ title, description, theme, user, current, path, narrow = false, scripts = [], children }) {
  return (
    <html lang="en" data-theme={theme.name}>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {description && <meta name="description" content={description} />}
        <title>{`${title} — Codex Monstrorum`}</title>
        <link rel="icon" href="/images/favicon.png" type="image/png" />
        <link rel="stylesheet" href="/css/style.css" />
        <script src="/js/theme.js" defer />
        {scripts.map((src) => <script key={src} src={src} defer />)}
      </head>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <Header user={user} theme={theme} current={current} path={path} />
        <main id="main" className={narrow ? 'page page--narrow' : 'page'}>{children}</main>
        <Footer theme={theme} />
        <a className="to-top" href="#top" aria-label="Back to top">↑</a>
      </body>
    </html>
  );
}
