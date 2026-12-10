import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../features/auth/AuthContext';

export function Layout() {
  const { session, signOut } = useAuth();
  const navClass = ({ isActive }: { isActive: boolean }) => `nav-link${isActive ? ' active' : ''}`;

  return (
    <>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to={session ? '/events' : '/login'} className="brand">
            Stubs
            <span className="brand-dot" aria-hidden="true">
              .
            </span>
          </Link>
          {session && (
            <nav aria-label="Main" className="nav">
              <NavLink to="/events" className={navClass}>
                Events
              </NavLink>
              <NavLink to="/bookings" className={navClass}>
                My bookings
              </NavLink>
              {session.user.role === 'ADMIN' && (
                <NavLink to="/admin" className={navClass}>
                  Admin
                </NavLink>
              )}
              <span className="nav-user" title={session.user.email}>
                {session.user.name}
              </span>
              <button
                type="button"
                className="btn btn-small btn-secondary"
                onClick={() => signOut()}
              >
                Log out
              </button>
            </nav>
          )}
        </div>
      </header>
      <main id="main" className="container main">
        <Outlet />
      </main>
    </>
  );
}
