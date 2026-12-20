import { useEffect, useRef, useState } from "react";
import logoWhite from "../assets/logo-white.svg";
import Icon from "./Icon.jsx";

const navIcons = {
  dashboard: "dashboard", "daily-updates": "tasks", leaves: "leave", timesheets: "timesheets", profile: "profile",
  payroll: "payroll", employees: "employees", projects: "projects", "timesheet-drafts": "timesheets", approvals: "approvals",
  calendar: "calendar", "leave-policies": "leave", reports: "reports", imports: "imports", audit: "audit", settings: "settings",
};

export default function PortalLayout({ groups, group, activePath, activeLabel, notifications, navigate, identity,
  security, onSecurity, onSignOut, signingOut, children, notice }) {
  const [drawer, setDrawer] = useState(false);
  const menu = useRef(null);
  const closeButton = useRef(null);
  useEffect(() => {
    if (!drawer) return;
    const opener = menu.current;
    closeButton.current?.focus();
    const close = (event) => { if (event.key === "Escape") setDrawer(false); };
    const desktop = window.matchMedia("(min-width: 961px)");
    const resize = () => { if (desktop.matches) setDrawer(false); };
    window.addEventListener("keydown", close);
    desktop.addEventListener("change", resize);
    return () => {
      window.removeEventListener("keydown", close);
      desktop.removeEventListener("change", resize);
      if (!desktop.matches) opener?.focus();
    };
  }, [drawer]);

  function follow(event, href) {
    navigate(event, href);
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
      setDrawer(false);
      if (security) onSecurity();
    }
  }

  const initials = identity.email.split("@")[0].split(/[._-]/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return <div className="portal-shell">
    <a href="#main-content" className="skip-link">Skip to content</a>
    {drawer && <button type="button" className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setDrawer(false)} />}
    <aside id="portal-sidebar" className={`portal-sidebar ${drawer ? "sidebar-open" : ""}`} aria-label="Portal sidebar">
      <div className="sidebar-brand">
        <img src={logoWhite} alt="Infystrat Software Services" />
        <button ref={closeButton} type="button" className="sidebar-close" aria-label="Close navigation" onClick={() => setDrawer(false)}><Icon name="close" /></button>
      </div>
      <div className="sidebar-portal">
        <span className="sidebar-caption">Portal</span>
        {groups.length > 1 ? <div className="portal-switch" role="group" aria-label="Switch portal">
          {groups.map((item) => { const href = `/${item.prefix}/${item.entries[0][0]}`; return <a key={item.prefix} href={href}
            aria-current={item.prefix === group?.prefix ? "true" : undefined} className={item.prefix === group?.prefix ? "selected" : ""} onClick={(event) => follow(event, href)}>{item.name}</a>; })}
        </div> : <div className="sidebar-portal-name">{group?.name || "HRMS"} portal</div>}
      </div>
      <nav className="sidebar-nav" aria-label="Portal navigation">
        <span className="sidebar-caption">Workspace</span>
        {group?.entries.map(([route, label]) => {
          const href = `/${group.prefix}/${route}`;
          return <a key={route} href={href} onClick={(event) => follow(event, href)} aria-current={!security && activePath === href ? "page" : undefined}>
            <Icon name={navIcons[route]} /><span>{label}</span>
          </a>;
        })}
        {notifications && <a href="/notifications" onClick={(event) => follow(event, "/notifications")} aria-current={!security && activePath === "/notifications" ? "page" : undefined}>
          <Icon name="notifications" /><span>Notifications</span>
        </a>}
      </nav>
      <div className="sidebar-footer">
        <button type="button" aria-current={security ? "page" : undefined} onClick={() => { onSecurity(); setDrawer(false); window.scrollTo(0, 0); }}><Icon name="security" /><span>Account security</span></button>
        <button type="button" disabled={signingOut} onClick={onSignOut}><Icon name="logout" /><span>{signingOut ? "Signing out…" : "Sign out"}</span></button>
      </div>
    </aside>
    <div className="portal-workspace" inert={drawer}>
      <header className="portal-topbar">
        <div className="topbar-location">
          <button ref={menu} type="button" className="menu-toggle" aria-label="Open navigation" aria-controls="portal-sidebar" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" size={20} /></button>
          <span className="topbar-portal">{group?.name || "HRMS"} portal</span><Icon className="topbar-chevron" name="chevron" size={14} />
          <span className="topbar-page">{security ? "Account security" : activeLabel}</span>
        </div>
        <div className="topbar-user"><span className="user-avatar" aria-hidden="true">{initials || "U"}</span>
          <div className="user-info"><strong>{identity.email}</strong><span>{identity.roles.map((role) => role.charAt(0) + role.slice(1).toLowerCase()).join(" · ")}</span></div>
        </div>
      </header>
      <main className="portal-content" id="main-content" tabIndex={-1}>
        {notice && <p className="feedback feedback-info" role="status">{notice}</p>}
        {children}
      </main>
    </div>
  </div>;
}
