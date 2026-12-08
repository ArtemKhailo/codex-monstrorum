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
