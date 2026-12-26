export function payslipMonth(filename) {
  return filename.match(/(?:^|[-_ ])(20\d{2}-(?:0[1-9]|1[0-2]))\.pdf$/i)?.[1] || "";
}

export function uploadIssue(row, rows, existing, latestMonth, maxBytes) {
  if (!/\.pdf$/i.test(row.file.name) || !row.file.size || row.file.size > maxBytes) return "Choose a PDF up to 5 MiB.";
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(row.month)) return "Select a pay month.";
  if (row.month > latestMonth) return "Future months are unavailable.";
  if (rows.some((other) => other.id !== row.id && other.month === row.month)) return "Duplicate month. Change or remove one file.";
  const revisions = existing.get(row.month) || [];
  if (revisions.some(({ status }) => status === "READY" || status === "UPLOAD_PENDING")) return "Existing draft. Review it in Payslip records.";
  if (revisions.some(({ status }) => status === "PUBLISHED") && !row.replace) return "Confirm replacement or remove this file.";
  return "";
}

export async function employeePayslips(request, employeeId) {
  const existing = new Map();
  const params = new URLSearchParams({ employeeId });
  do {
    const page = await request(`/payroll/admin?${params}`);
    for (const item of page.items) existing.set(item.payMonth, item.revisions);
    if (page.nextCursor) params.set("cursor", page.nextCursor);
    else params.delete("cursor");
  } while (params.has("cursor"));
  return existing;
}
