// Log in and Sign up. The forms are plain HTML POST forms: they work even without JavaScript.
// js/auth.js (Lab 3) still checks the fields in the browser before sending.

import Layout from './Layout.jsx';

/** One form field with an optional server-side error under it */
function Field({ id, label, error, hint, children }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

/** aria attributes for an input: hint and error are announced by screen readers */
function described(id, { hint, error }) {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return { 'aria-describedby': ids || undefined, 'aria-invalid': error ? 'true' : undefined };
}

function Status({ id, error }) {
  return (
    <p className={error ? 'form-status form-status--error' : 'form-status'} id={id} role="status" aria-live="polite">
      {error}
    </p>
  );
}

function AlreadyIn({ user }) {
  if (!user) return null;
  return <p className="form-status form-status--success">You are already logged in as <strong>{user.username}</strong>. Log out first to use another account.</p>;
}

export function LoginPage({ user, theme, path, next = '/', values = {}, fieldErrors = {}, error }) {
  return (
    <Layout title="Log in" user={user} theme={theme} path={path} current="login" narrow scripts={['/js/auth.js']}>
      <section className="auth" aria-labelledby="login-title">
        <img className="auth__emblem" src="/images/emblem.webp" alt="" width="96" height="96" />
        <h1 className="page-title" id="login-title">Welcome back</h1>
        <p className="auth__intro">Log in to rate monsters, leave comments and keep your character sheets.</p>
        <AlreadyIn user={user} />

        <form className="auth__form" id="login-form" action="/login.html" method="post" data-server="true">
          <input type="hidden" name="next" value={next} />
          <Field id="l-username" label="Username" error={fieldErrors.username}>
            <input type="text" id="l-username" name="username" autoComplete="username" required minLength="3" maxLength="20"
              pattern="[A-Za-z0-9_]+" defaultValue={values.username ?? ''} {...described('l-username', { error: fieldErrors.username })} />
          </Field>
          <Field id="l-password" label="Password" error={fieldErrors.password}>
            <input type="password" id="l-password" name="password" autoComplete="current-password" required
              {...described('l-password', { error: fieldErrors.password })} />
          </Field>
          <button className="button button--wide" type="submit">Log in</button>
          <Status id="login-status" error={error} />
        </form>

        <p className="demo-hint">Demo accounts: <strong>artem</strong> / <strong>dragon123</strong>, <strong>dm_olena</strong> / <strong>owlbear42</strong></p>
        <p className="auth__switch">No account? <a href="/signup.html">Sign up</a></p>
      </section>
    </Layout>
  );
}

const ROLE_OPTIONS = [['dm', 'Dungeon Master'], ['player', 'Player'], ['both', 'Both']];

export function SignupPage({ user, theme, path, values = {}, fieldErrors = {}, error }) {
  const e = fieldErrors;
  return (
    <Layout title="Sign up" user={user} theme={theme} path={path} current="signup" narrow scripts={['/js/auth.js']}>
      <section className="auth" aria-labelledby="signup-title">
        <img className="auth__emblem" src="/images/emblem.webp" alt="" width="96" height="96" />
        <h1 className="page-title" id="signup-title">Join the Codex</h1>
        <p className="auth__intro">Create an account to rate monsters, leave comments, forge your own creatures and keep character sheets.</p>
        <AlreadyIn user={user} />

        <form className="auth__form" id="signup-form" action="/signup.html" method="post" data-server="true">
          <Field id="s-username" label="Username" error={e.username} hint="3–20 characters: Latin letters, digits and underscores.">
            <input type="text" id="s-username" name="username" autoComplete="username" required minLength="3" maxLength="20"
              pattern="[A-Za-z0-9_]+" defaultValue={values.username ?? ''}
              {...described('s-username', { hint: true, error: e.username })} />
          </Field>
          <Field id="s-email" label="E-mail" error={e.email}>
            <input type="email" id="s-email" name="email" autoComplete="email" required defaultValue={values.email ?? ''}
              {...described('s-email', { error: e.email })} />
          </Field>
          <Field id="s-password" label="Password" error={e.password} hint="At least 8 characters. It is stored only as a scrypt hash.">
            <input type="password" id="s-password" name="password" autoComplete="new-password" required minLength="8"
              {...described('s-password', { hint: true, error: e.password })} />
          </Field>
          <div className="field">
            <label htmlFor="s-password2">Repeat password</label>
            <input type="password" id="s-password2" name="password_repeat" autoComplete="new-password" required minLength="8"
              {...described('s-password2', { error: e.password_repeat })} />
            <p className="match" id="s-password-match" aria-live="polite" />
            {e.password_repeat && <p className="field-error" id="s-password2-error">{e.password_repeat}</p>}
          </div>
          <Field id="s-role" label="I usually play as">
            <select id="s-role" name="role" defaultValue={values.role ?? 'both'}>
              {ROLE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          <button className="button button--wide" type="submit">Create account</button>
          <Status id="signup-status" error={error} />
        </form>

        <p className="auth__switch">Already have an account? <a href="/login.html">Log in</a></p>
      </section>
    </Layout>
  );
}
