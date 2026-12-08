const TITLES = {
  timeout: 'The server is too slow',
  network: 'No connection to the server',
  'not-found': 'Nothing found',
  'rate-limit': 'Too many requests',
  server: 'The server is having trouble',
  http: 'The request was rejected',
  parse: 'The answer is broken',
  data: 'Unexpected answer',
  'geo-denied': 'Location access denied',
  'geo-unavailable': 'Location unknown',
  'geo-timeout': 'Location took too long',
  'geo-unsupported': 'No geolocation',
  unauthorized: 'Log in first',
  forbidden: 'Not allowed',
  conflict: 'Not possible',
  validation: 'Please check the form',
};

/** Explains a failed request and offers to repeat it. */
export default function ErrorBox({ error, onRetry, compact = false }) {
  return (
    <div className={compact ? 'error-box error-box--compact' : 'error-box'} role="alert">
      <p className="error-box__title">{TITLES[error.kind] ?? 'Something went wrong'}</p>
      <p className="error-box__text">{error.message}</p>
      {onRetry && (
        <button className="button button--small" type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
