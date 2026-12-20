const paths = {
  dashboard: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  employees: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8",
  projects: "M3 7h7l2 2h9v11H3z M3 7V4h7l2 3h9v2",
  timesheets: "M8 3h8v3H8z M8 5H5v16h14V5h-3 M8 11h8 M8 15h8 M8 19h5",
  tasks: "M9 6h11 M9 12h11 M9 18h11 M3 6l1 1 2-2 M3 12l1 1 2-2 M3 18l1 1 2-2",
  approvals: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z M8 11l3 3 5-5",
  calendar: "M3 6h18v15H3z M7 3v6 M17 3v6 M3 10h18 M7 14h2 M12 14h2 M17 14h1 M7 18h2 M12 18h2",
  leave: "M3 6h18v15H3z M7 3v6 M17 3v6 M3 10h18 M8 15l3 3 5-5",
  reports: "M4 3v18h17 M8 17v-5 M13 17V7 M18 17V4",
  payroll: "M3 6h18v13H3z M3 10h18 M7 15h4 M16 15h1",
  imports: "M12 3v12 M7 8l5-5 5 5 M4 15v6h16v-6",
  audit: "M8 3h8v3H8 M8 5H5v16h14V5h-3 M9 11h6 M9 15h6 M9 18h4",
  settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M10 2h4l1 3 3 1 3 3-1 3 1 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 1-3-1-3 3-3 3-1z",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 6 0 0 1 16 0v2z",
  notifications: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",
  security: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2",
  logout: "M10 3H4v18h6 M10 12h11 M17 8l4 4-4 4",
  menu: "M4 6h16 M4 12h16 M4 18h16",
  close: "M6 6l12 12 M18 6L6 18",
  chevron: "M9 18l6-6-6-6",
  refresh: "M20 11a8 8 0 1 0-2 6 M20 4v7h-7",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2",
  empty: "M4 4h16v16H4z M4 14h5l2 3h2l2-3h5",
  info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 11v5 M12 7h.01",
  download: "M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4",
  preview: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  email: "M3 5h18v14H3z M3 6l9 7 9-7",
  back: "M19 12H5 M11 6l-6 6 6 6",
  edit: "M13 6l5 5 M4 20l5-1 12-12-4-4L5 15z",
  plus: "M12 5v14 M5 12h14",
};

export default function Icon({ name, className = "", size = 18 }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
    <path d={paths[name] || paths.info} />
  </svg>;
}
