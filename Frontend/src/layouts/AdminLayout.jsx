import { useState } from "react";
import { useAuth } from "../context/AuthContext";


const NAV_ITEMS = [
  { key: "inventory",  label: "📦 Inventory"       },
  { key: "pos-orders", label: "🛒 POS & Orders"     },
  { key: "promotions", label: "🏷️ Promotions"       },
  { key: "analytics",  label: "📊 Analytics"        },
];


export default function AdminLayout({ page, onNav, children }) {
  const { auth, logout } = useAuth();
  const name = auth?.user?.firstName ?? auth?.user?.username ?? "Admin";

  return (
    <div className="layout">

      {/* ── Sidebar ── */}
      <aside className="sidebar">

        {/* Brand */}
        <div className="brand">
          <div className="logo">R</div>
          <div>
            <strong>Remedios</strong>
            <small>Plastic Ware &amp; Native Products</small>
          </div>
        </div>

        {/* Nav links */}
        <nav>
          {NAV_ITEMS.map(({ key, label }) => (
            <button
              key={key}
              className={`sidebar-link${page === key ? " active" : ""}`}
              onClick={() => onNav(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Footer — user info + logout */}
        <div className="sidebar-footer">
          <span className="sidebar-user">
            👤 {name}
            <span className="sidebar-role"> · Admin</span>
          </span>
          <button className="sidebar-logout" onClick={logout}>
            Sign out
          </button>
        </div>

      </aside>

      {/* ── Main content ── */}
      <main className="content">
        {children}
      </main>

    </div>
  );
}
