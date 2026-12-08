// Small pieces shared by several server-rendered pages.

export const monsterHref = (index) => `/monster.html?index=${encodeURIComponent(index)}`;

/** ★★★★☆ with a text alternative for screen readers */
export function Stars({ value }) {
  const full = Math.round(Number(value) || 0);
  return (
    <span className="stars" role="img" aria-label={`${value} out of 5 stars`}>
      {'★'.repeat(full)}{'☆'.repeat(5 - full)}
    </span>
  );
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function CommentDate({ iso }) {
  return <time dateTime={iso}>{DATE_FORMAT.format(new Date(iso))}</time>;
}

/**
 * One comment as <li>. Used by the monster page (Lab 5) AND by the API endpoint
 * /api/monsters/{index}/comments.html (Lab 6), so both produce exactly the same markup.
 */
export function CommentItem({ comment, viewer }) {
  const canDelete = Boolean(viewer && (viewer.isAdmin || viewer.username === comment.username));
  return (
    <li data-comment-id={comment.id}>
      <article className="comment">
        <header className="comment__head">
          <strong>{comment.username}</strong>
          <Stars value={comment.rating} />
          <CommentDate iso={comment.created_at} />
          {canDelete && (
            // works with JavaScript only (js/comments.js), so it is hidden until the script shows it
            <button type="button" className="link-button comment__delete" data-delete-comment={comment.id} hidden>
              Delete
            </button>
          )}
        </header>
        <p>{comment.body}</p>
      </article>
    </li>
  );
}
