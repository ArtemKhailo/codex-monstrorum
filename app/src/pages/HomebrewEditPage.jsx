import { Link, useNavigate, useParams } from 'react-router';
import { useApi, useTitle } from '../hooks.js';
import ErrorBox from '../components/ErrorBox.jsx';
import HomebrewForm from '../components/HomebrewForm.jsx';

// Route /workshop/:id/edit — the author fixes the monster and sends it to moderation again
export default function HomebrewEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { status, data, error, reload } = useApi(`/api/homebrew/${encodeURIComponent(id)}`);
  const monster = data?.item;
  useTitle(monster ? `Edit ${monster.name}` : 'Edit');

  return (
    <>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/workshop">Workshop</Link></li>
          {monster && <li><Link to={`/workshop/${monster.id}`}>{monster.name}</Link></li>}
          <li><span aria-current="page">Edit</span></li>
        </ol>
      </nav>
      {status === 'loading' && <p className="hint">Loading…</p>}
      {status === 'failed' && <ErrorBox error={error} onRetry={reload} />}
      {monster && !monster.canEdit && <p className="form-status form-status--error">Only the author can edit this monster.</p>}
      {monster?.canEdit && (
        <section className="section">
          {monster.status === 'rejected' && <p className="form-status form-status--error">Rejected: {monster.reviewNote}</p>}
          <HomebrewForm key={monster.id} existing={monster} title={`Edit ${monster.name}`} onSaved={(item) => navigate(`/workshop/${item.id}`)} />
        </section>
      )}
    </>
  );
}
