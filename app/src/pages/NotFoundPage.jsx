import { Link, useLocation } from 'react-router';
import { useTitle } from '../hooks.js';

// Route "*": any address inside the app that no other route matched
export default function NotFoundPage() {
  useTitle('Not found');
  const { pathname } = useLocation();
  return (
    <section className="auth" aria-labelledby="nf-title">
      <p className="error-code" aria-hidden="true">404</p>
      <h1 className="page-title" id="nf-title">Page not found</h1>
      <p>There is nothing at {pathname}.</p>
      <p className="auth__switch"><a href="/">Home</a> · <Link to="/bestiary">Bestiary</Link> · <Link to="/workshop">Workshop</Link></p>
    </section>
  );
}
