import { Navigate, Outlet, useLocation } from 'react-router';
import { useAppSelector } from '../../app/hooks';
import styles from './guards.module.css';

function CheckingSession() {
  return (
    <div role="status" className={styles.checking}>
      Checking your session…
    </div>
  );
}

/** Wraps pages that need a login. */
export function RequireAuth() {
  const status = useAppSelector((state) => state.auth.status);
  const location = useLocation();

  if (status === 'unknown') return <CheckingSession />;
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

/** Wraps the login and register pages: a logged-in person goes to the dashboard instead. */
export function RedirectIfAuthenticated() {
  const status = useAppSelector((state) => state.auth.status);

  if (status === 'unknown') return <CheckingSession />;
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <Outlet />;
}
