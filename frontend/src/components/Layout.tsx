import { NavLink, Outlet } from "react-router-dom";

import { useUser } from "../lib/auth";
import { Icon, type IconName } from "./Icon";
import { NotificationCenter } from "./NotificationCenter";

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: "/", label: "Today", icon: "home", end: true },
  { to: "/log", label: "Log meal", icon: "camera" },
  { to: "/meals", label: "Meal history", icon: "meals" },
  { to: "/menu", label: "Office menu", icon: "calendar" },
  { to: "/water", label: "Water", icon: "water" },
  { to: "/suggestions", label: "Suggestions", icon: "spark" },
  { to: "/profile", label: "Profile", icon: "user" },
];

// Admins manage the app; they don't track their own meals.
const ADMIN_NAV: typeof NAV = [
  { to: "/", label: "Overview", icon: "home", end: true },
  { to: "/admin/users", label: "Users", icon: "users" },
  { to: "/admin/menu", label: "Office menu", icon: "calendar" },
  { to: "/profile", label: "Profile", icon: "user" },
];

export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`brand ${className}`}>
      <span className="brand-mark">
        <Icon name="leaf" size={18} />
      </span>
      Food Agent
    </span>
  );
}

export function Layout() {
  const user = useUser();
  const nav = user.is_admin ? ADMIN_NAV : NAV;
  return (
    <div className={`shell ${user.is_admin ? "shell-admin" : ""}`}>
      <aside className="sidebar">
        <Brand />
        <nav>
          {nav.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
              <Icon name={item.icon} />
              <span className="nav-text">{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-user">
          <span className="avatar" aria-hidden>
            {user.preferred_name.slice(0, 1).toUpperCase()}
          </span>
          <span className="sidebar-user-name">{user.preferred_name}</span>
          {user.is_admin && <span className="role-badge">Admin</span>}
        </div>
      </aside>

      <div className="main">
        <div className="topbar">
          <Brand className="brand-mobile" />
          {user.is_admin ? (
            <span className="role-pill role-pill-sm">
              <Icon name="shield" size={15} /> Admin
            </span>
          ) : (
            <NotificationCenter />
          )}
        </div>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
