import { useSelector } from 'react-redux';
import { selectIsBusy } from '../store/store.js';

/** Thin gold bar at the top of the window while any request is running. */
export default function ProgressBar() {
  const busy = useSelector(selectIsBusy);
  if (!busy) return null;
  return <div className="progress" role="progressbar" aria-label="Loading data from the server" />;
}
