import { NavLink, Outlet } from 'react-router-dom';

export const APP_NAME = 'Rejselogbog';

export default function Layout() {
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/favicon.svg" alt="" width={26} height={26} />
          <span>{APP_NAME}</span>
        </NavLink>
        <nav className="topnav">
          <NavLink to="/" end>Kort</NavLink>
          <NavLink to="/profil">Profil</NavLink>
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
