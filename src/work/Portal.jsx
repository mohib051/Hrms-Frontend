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
import AccessManagement from "./AccessManagement.jsx";
import { can } from "./access.js";
import { AssignedTimesheets, Projects } from "./AssignedWork.jsx";
import PortalLayout from "./PortalLayout.jsx";

const employeePages = [
  ["dashboard", "Dashboard", EmployeeDashboard],
  ["daily-updates", "Work updates", WorkUpdates], ["leaves", "Leave", EmployeeLeave],
  ["timesheets", "Timesheets", EmployeeTimesheets], ["profile", "Profile", Directory],
  ["payroll", "Salary & Payroll", EmployeePayroll],
];
const employeeAccess = ["dashboard.self", "task.read", "leave.read", "timesheet.read", "employee.read", "payroll.self"];

export default function Portal({ session, identity, security, securityContent, onSecurity, onSignOut, signingOut, notice }) {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  const has = (name) => can(identity, name);
  const adminPages = [
    ...(has("dashboard.admin") ? [["dashboard", "Dashboard", AdminDashboard]] : has("dashboard.team") ? [["dashboard", "Dashboard", TeamHome]] : []),
    ...(can(identity, "employee.read", "ORG") || can(identity, "employee.read", "ASSIGNED") ? [["employees", "Employees", Directory]] : []),
    ...(has("project.read") ? [["projects", "Projects", Projects]] : []),
    ...(has("timesheet.edit_assigned") ? [["timesheet-drafts", "Timesheet drafts", AssignedTimesheets]] : []),
    ...(["leave.read", "timesheet.read", "attendance.review"].some((name) => can(identity, name, "ORG") || can(identity, name, "ASSIGNED")) ? [["approvals", "Approvals", Approvals]] : []),
    ...(has("calendar.manage") ? [["calendar", "Calendar", AdminCalendar]] : []),
    ...(has("leave.policy") ? [["leave-policies", "Leave policies", LeaveAdmin]] : []),
    ...(["attendance.read", "leave.read", "timesheet.read"].some((name) => can(identity, name, "ORG") || can(identity, name, "ASSIGNED")) ? [["reports", "Reports", Reports]] : []),
    ...(has("payroll.read") ? [["payroll", "Salary & Payroll", AdminPayroll]] : []),
    ...(has("import.manage") ? [["imports", "Imports", ImportAdmin]] : []),
    ...(has("audit.read") ? [["audit", "Audit", Audit]] : []),
    ...(has("role.manage") ? [["settings", "Access management", AccessManagement]] : []),
  ];
  const groups = [
    ...(identity.employeeId && identity.roles.includes("EMPLOYEE") ? [{ name: "Employee", prefix: "employee", entries: employeePages.filter((_, index) => can(identity, employeeAccess[index], "SELF")) }] : []),
    ...(identity.roles.some((role) => ["ADMIN", "MANAGER", "HR", "FINANCE"].includes(role)) ? [{ name: "Admin", prefix: "admin", entries: adminPages }] : []),
  ].filter((item) => item.entries.length);
  const group = groups.find(({ prefix }) => path.startsWith(`/${prefix}/`)) || groups[0];
  const employeeRoute = group?.prefix === "admin" && /^\/admin\/employees\/([^/]+)\/?$/.exec(path);
  const active = group?.entries.find(([route]) => path === `/${group.prefix}/${route}` || (employeeRoute && route === "employees")) || group?.entries[0];
  const employeeId = active?.[0] === "employees" && employeeRoute ? employeeRoute[1] : undefined;
  const Page = path === "/notifications" ? Notifications : active?.[2];
  const activePath = path === "/notifications" ? path : active ? `/${group.prefix}/${active[0]}` : "/";

  function navigate(event, value) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (value !== window.location.pathname) {
      history.pushState(null, "", value);
      window.scrollTo(0, 0);
    }
    setPath(value);
  }

  return <PortalLayout groups={groups} group={group} activePath={activePath} activeLabel={path === "/notifications" ? "Notifications" : employeeId ? "Employee profile" : active?.[1] || "Workspace"}
    notifications={has("notification.read")} navigate={navigate} identity={identity} security={security} onSecurity={onSecurity}
    onSignOut={onSignOut} signingOut={signingOut} notice={notice}>
    {security ? securityContent : Page ? <Page key={activePath} session={session} identity={identity} portal={group?.prefix} page={active?.[0]} employeeId={employeeId} navigate={navigate} />
      : <section className="panel"><p>Your account has no employee profile or assigned portal role.</p></section>}
  </PortalLayout>;
}
