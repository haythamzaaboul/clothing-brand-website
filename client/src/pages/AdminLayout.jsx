import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { Auth } from "../lib/auth";
import "./AdminLayout.css";

export default function AdminLayout({ currentUser }) {
  const nav = useNavigate();

  async function handleLogout() {
    await Auth.logout();
    nav("/admin/login", { replace: true });
  }

  const linkClass = ({ isActive }) =>
    `al-navlink${isActive ? " active" : ""}`;

  return (
    <div className="admin-layout">
      <aside className="al-sidebar">
        <div className="al-brand">
          <span className="al-dot" aria-hidden>●</span>
          <span>Admin</span>
        </div>

        <nav className="al-nav">
          <NavLink to="." end className={linkClass}>Dashboard</NavLink>
          <NavLink to="products" className={linkClass}>Products</NavLink>
          <NavLink to="orders" className={linkClass}>Orders</NavLink>
          <NavLink to="settings" className={linkClass}>Settings</NavLink>
        </nav>

        <div className="al-spacer" />
        <div className="al-user">
          <div className="al-email" title={currentUser?.email}>
            {currentUser?.email}
          </div>
          <button className="al-btn al-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      <main className="al-main">
        <Outlet />
      </main>
    </div>
  );
}
