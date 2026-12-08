import Layout from './Layout.jsx';
import ErrorBox from '../components/ErrorBox.jsx';

export default function ErrorPage({ user, theme, path, code, title, message, error, retry }) {
  return (
    <Layout title={title} user={user} theme={theme} path={path} narrow>
      <section className="auth" aria-labelledby="error-title">
        <p className="error-code" aria-hidden="true">{code}</p>
        <h1 className="page-title" id="error-title">{title}</h1>
        {message && <p>{message}</p>}
        {error && <ErrorBox error={error} />}
        <p className="auth__switch">
          {retry && <><a className="button button--small" href={retry}>Try again</a>{' '}</>}
          <a href="/">Home</a> · <a href="/bestiary.html">Bestiary</a>
        </p>
      </section>
    </Layout>
  );
}
