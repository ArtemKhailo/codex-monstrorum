/** The user's picture, or the first letter of the name in a circle when there is none. */
export default function Avatar({ user, size = 'small' }) {
  return user.avatar
    ? <img className={`avatar avatar--${size}`} src={user.avatar} alt="" width={size === 'large' ? 96 : 32} height={size === 'large' ? 96 : 32} />
    : <span className={`avatar avatar--${size} avatar--letter`} aria-hidden="true">{user.username[0].toUpperCase()}</span>;
}
