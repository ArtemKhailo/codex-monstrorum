import { Component, useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { logOut } from '../store/sessionSlice.js';
import Avatar from './Avatar.jsx';
import ErrorBox from './ErrorBox.jsx';

// <NavLink> knows which route is open and sets aria-current="page" (the gold underline from style.css)
const navLink = (to, label) => <li><NavLink to={to}>{label}</NavLink></li>;

function Header() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useSelector((state) => state.session.user);
  const night = document.documentElement.dataset.theme === 'night';
  const here = location.pathname + location.search;

  const handleLogOut = async () => {
    await dispatch(logOut());
    navigate('/bestiary');
  };

  return (
    <header className="site-header" id="top">
      <div className="site-header__inner">
        {/* "/" is a page rendered by the server (Lab 5), so it is an ordinary link, not a route */}
        <a className="brand" href="/">
          <img className="brand__emblem" src="/images/emblem.webp" alt="" width="44" height="44" />
          <span className="brand__name">Codex Monstrorum</span>
        </a>
        <nav className="main-nav" aria-label="Main">
          <ul>
            {navLink('/bestiary', 'Bestiary')}
            {navLink('/workshop', 'Workshop')}
            {navLink('/characters', 'Characters')}
            {navLink('/guide', 'Guide')}
          </ul>
        </nav>
        <div className="site-header__actions">
          <label className="theme-toggle" title="Night theme">
            <input type="checkbox" id="theme-toggle" role="switch" defaultChecked={night} />
            <span className="theme-toggle__icon" aria-hidden="true">☾</span>
            <span className="visually-hidden">Night theme</span>
          </label>
          {user ? (
            <ProfileMenu user={user} onLogOut={handleLogOut} />
          ) : (
            <a className="button button--small" href={`/login.html?next=${encodeURIComponent(here)}`}>Log in</a>
          )}
        </div>
      </div>
    </header>
  );
}

/** Avatar with a drop-down menu (<details>: opens with a click or Enter, works without extra JavaScript) */
function ProfileMenu({ user, onLogOut }) {
  const menu = useRef(null);
  const location = useLocation();
  useEffect(() => { if (menu.current) menu.current.open = false; }, [location]); // close after moving to another page

  return (
    <details className="profile-menu" ref={menu}>
      <summary aria-label={`Menu of ${user.username}`}>
        <Avatar user={user} />
        <span className="profile-menu__name">{user.username}</span>
      </summary>
      <ul className="profile-menu__list">
        <li><Link to="/profile">Profile</Link></li>
        <li><Link to="/profile#monsters">My monsters</Link></li>
        <li><Link to="/characters">My characters</Link></li>
        {user.isAdmin && <li><Link to="/admin">Admin panel</Link></li>}
        <li><button type="button" className="link-button" onClick={onLogOut}>Log out</button></li>
      </ul>
    </details>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <p><NavLink to="/about">About</NavLink> · <Link to="/about#contact">Contact</Link> · Data source: <a href="https://www.dnd5eapi.co" rel="external">D&amp;D 5e API</a> · <a href="/api/docs">Our API</a></p>
      <p className="site-footer__legal">This site includes material from the System Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC BY 4.0.</p>
    </footer>
  );
}

/** After moving to another page: scroll to the top, or to #anchor once the page has drawn it. */
function useScrollOnNavigate() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) { window.scrollTo(0, 0); return undefined; }
    let tries = 0;
    const timer = setInterval(() => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (target || ++tries > 20) {
        clearInterval(timer);
        target?.scrollIntoView();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [pathname, hash]);
}

/**
 * If a page breaks while drawing (e.g. the server sent data in an unexpected shape),
 * show a message with a reload button instead of an empty page. Header and footer stay usable.
 */
class PageErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error('Page crashed:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <ErrorBox
        error={{ kind: 'data', message: 'This page could not be shown. If the server was just updated, restart it and reload the page.' }}
        onRetry={() => window.location.reload()}
      />
    );
  }
}

/** Frame of every page of the React Router app; <Outlet /> is where the current page goes. */
export default function SiteLayout() {
  useScrollOnNavigate();
  const { pathname } = useLocation();
  return (
    <>
      <Header />
      <main id="main" className="page">
        {/* key: going to another page starts with a clean boundary */}
        <PageErrorBoundary key={pathname}>
          <Outlet />
        </PageErrorBoundary>
      </main>
      <Footer />
    </>
  );
}
