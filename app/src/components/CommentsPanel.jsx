import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { api } from '../api/siteApi.js';
import ErrorBox from './ErrorBox.jsx';

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const stars = (n) => `${'★'.repeat(Math.round(n))}${'☆'.repeat(5 - Math.round(n))}`;

/**
 * Ratings & comments through the REST API (JSON): portions of 5 with "Load more",
 * a new comment without reloading, deleting your own.
 * url: e.g. "/api/homebrew/3/comments"; canPost: false hides the form (e.g. not published yet).
 */
export default function CommentsPanel({ url, canPost = true, loginNext }) {
  const user = useSelector((state) => state.session.user);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 0, totalPages: 1, total: 0, average: null });
  const [state, setState] = useState({ status: 'loading', error: null });
  const [form, setForm] = useState({ rating: '5', body: '', sending: false, message: null });

  const load = async (page) => {
    setState({ status: 'loading', error: null });
    try {
      const data = await api('GET', `${url}?page=${page}`);
      setItems((previous) => {
        const known = new Set(previous.map((c) => c.id));
        return page === 1 ? data.items : [...previous, ...data.items.filter((c) => !known.has(c.id))];
      });
      setMeta({ page: data.page, totalPages: data.totalPages, total: data.total, average: data.average });
      setState({ status: 'idle', error: null });
    } catch (error) {
      setState({ status: 'failed', error: { kind: error.kind, message: error.message } });
    }
  };

  useEffect(() => { load(1); }, [url]);

  const post = async (event) => {
    event.preventDefault();
    setForm((f) => ({ ...f, sending: true, message: null }));
    try {
      const data = await api('POST', url, { body: { rating: Number(form.rating), body: form.body } });
      setItems((previous) => [data.comment, ...previous]);
      setMeta((m) => ({ ...m, total: data.total, average: data.average }));
      setForm({ rating: '5', body: '', sending: false, message: { type: 'success', text: 'Thank you! Your comment is saved.' } });
    } catch (error) {
      setForm((f) => ({ ...f, sending: false, message: { type: 'error', text: error.message } }));
    }
  };

  const remove = async (id) => {
    try {
      const data = await api('DELETE', `/api/comments/${id}`);
      setItems((previous) => previous.filter((c) => c.id !== id));
      setMeta((m) => ({ ...m, total: data.total, average: data.average }));
    } catch (error) {
      setState({ status: 'failed', error: { kind: error.kind, message: error.message } });
    }
  };

  return (
    <section className="section comments" aria-labelledby="hb-comments-title" aria-busy={state.status === 'loading'}>
      <h2 className="section__title" id="hb-comments-title">Ratings &amp; Comments</h2>
      <p className="rating rating--big">
        {meta.total > 0 ? <><span className="stars" aria-hidden="true">{stars(meta.average)}</span> {meta.average} out of 5 · {meta.total} {meta.total === 1 ? 'rating' : 'ratings'}</> : 'No comments yet.'}
      </p>
      {state.status === 'failed' && <ErrorBox error={state.error} onRetry={() => load(meta.page + 1 || 1)} />}
      <ul className="comments__list">
        {items.map((c) => (
          <li key={c.id}>
            <article className="comment">
              <header className="comment__head">
                <strong>{c.author}</strong>
                <span className="stars" role="img" aria-label={`${c.rating} out of 5 stars`}>{stars(c.rating)}</span>
                <time dateTime={c.createdAt}>{DATE.format(new Date(c.createdAt))}</time>
                {c.canDelete && <button type="button" className="link-button comment__delete" onClick={() => remove(c.id)}>Delete</button>}
              </header>
              <p>{c.body}</p>
            </article>
          </li>
        ))}
      </ul>
      {meta.page < meta.totalPages && (
        <p className="load-more">
          <button type="button" className="button button--ghost" disabled={state.status === 'loading'} onClick={() => load(meta.page + 1)}>
            {state.status === 'loading' ? 'Loading…' : 'Load more comments'}
          </button>
        </p>
      )}
      {canPost && (user ? (
        <form className="comment-form" onSubmit={post}>
          <h3 className="comment-form__title">Leave a comment as {user.username}</h3>
          <div className="field">
            <label htmlFor="hb-rating">Your rating</label>
            <select id="hb-rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{stars(n)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="hb-text">Comment</label>
            <textarea id="hb-text" rows="3" maxLength="1000" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          {form.message && <p className={`form-status form-status--${form.message.type}`} role="status">{form.message.text}</p>}
          <button className="button" type="submit" disabled={form.sending}>{form.sending ? 'Saving…' : 'Post comment'}</button>
        </form>
      ) : (
        <p className="comment-login"><a className="button button--small" href={`/login.html?next=${encodeURIComponent(loginNext)}`}>Log in</a> to leave a comment.</p>
      ))}
    </section>
  );
}
