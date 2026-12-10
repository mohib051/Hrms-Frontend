import { useEffect, useState } from "react";
import Directory from "../Directory.jsx";
import EmployeeLeave from "./EmployeeLeave.jsx";
import EmployeeTimesheets from "./EmployeeTimesheets.jsx";
import EmployeeDashboard from "./EmployeeDashboard.jsx";
import AdminDashboard from "./AdminDashboard.jsx";
import AdminCalendar from "./AdminCalendar.jsx";
import { Audit, Reports } from "./AdminReports.jsx";
import WorkUpdates from "./WorkUpdates.jsx";
import { Approvals } from "./ReviewWork.jsx";
import { ImportAdmin, LeaveAdmin, Notifications, TeamHome } from "./AdminWork.jsx";
import { AdminPayroll, EmployeePayroll } from "./Payroll.jsx";

const employeePages = [
  ["dashboard", "Dashboard", EmployeeDashboard],
  ["daily-updates", "Work updates", WorkUpdates], ["leaves", "Leave", EmployeeLeave],
  ["timesheets", "Timesheets", EmployeeTimesheets], ["profile", "Profile", Directory],
  ["payroll", "Salary & Payroll", EmployeePayroll],
];
const managerPages = [
  ["dashboard", "Dashboard", TeamHome], ["team", "Team", Directory],
  ["approvals", "Approvals", Approvals], ["reports", "Reports", Reports],
];
const hrPages = [
  ["dashboard", "Dashboard", AdminDashboard], ["employees", "Employees", Directory],
  ["approvals", "Approvals", Approvals], ["calendar", "Calendar", AdminCalendar],
  ["leave-policies", "Leave policies", LeaveAdmin], ["reports", "Reports", Reports],
];

export default function Portal({ session, identity }) {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  const hr = identity.roles.includes("HR_ADMIN");
  const sys = identity.roles.includes("SYSTEM_ADMIN");
  const groups = [
    ...(identity.employeeId ? [{ name: "Employee", prefix: "employee", entries: employeePages }] : []),
    ...(identity.roles.includes("MANAGER") ? [{ name: "Manager", prefix: "manager", entries: managerPages }] : []),
    ...(hr || sys ? [{ name: "Admin", prefix: "admin", entries: [
      ...(hr ? hrPages : []),
      ...(hr && sys ? [["payroll", "Salary & Payroll", AdminPayroll], ["imports", "Imports", ImportAdmin], ["audit", "Audit", Audit]] : []),
      ...(sys ? [["settings", "Settings", Directory]] : []),
    ] }] : []),
  ];
  const group = groups.find(({ prefix }) => path.startsWith(`/${prefix}/`)) || groups[0];
  const active = group?.entries.find(([route]) => path === `/${group.prefix}/${route}`) || group?.entries[0];
  const Page = path === "/notifications" ? Notifications : active?.[2];
  const activePath = path === "/notifications" ? path : active ? `/${group.prefix}/${active[0]}` : "/";

  function navigate(event, value) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (value !== window.location.pathname) history.pushState(null, "", value);
    setPath(value);
  }

  return <>
    <nav aria-label="Portal navigation" className="panel">
      <div className="flex flex-wrap gap-2 border-b border-portal-border pb-3">
        {groups.map((item) => {
          const href = `/${item.prefix}/${item.entries[0][0]}`;
          return <a key={item.prefix} href={href} onClick={(event) => navigate(event, href)}
            className={item.prefix === group?.prefix && path !== "/notifications"
              ? "rounded-md bg-portal-header px-3 py-2 font-semibold text-white"
              : "rounded-md px-3 py-2 font-semibold hover:bg-portal-surface"}>{item.name}</a>;
        })}
        <a href="/notifications" onClick={(event) => navigate(event, "/notifications")}
          aria-current={path === "/notifications" ? "page" : undefined}
          className="rounded-md px-3 py-2 font-semibold hover:bg-portal-surface">Notifications</a>
      </div>
      {group && path !== "/notifications" && <div className="flex flex-wrap gap-x-4 gap-y-2 pt-3">
        {group.entries.map(([route, label]) => {
          const href = `/${group.prefix}/${route}`;
          return <a key={route} href={href} onClick={(event) => navigate(event, href)}
            aria-current={activePath === href ? "page" : undefined}
            className={activePath === href ? "font-semibold underline decoration-2 underline-offset-4" : "hover:underline"}>{label}</a>;
        })}
      </div>}
    </nav>
    {Page ? <Page key={activePath} session={session} identity={identity} portal={group?.prefix} page={active?.[0]} navigate={navigate} />
      : <p>Your account has no employee profile or assigned portal role.</p>}
  </>;
}
