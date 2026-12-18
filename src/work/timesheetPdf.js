import { api } from "../api.js";

const width = 595;
const height = 842;
const scale = 2;
const monthFormatter = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const weekdays = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
const columns = [42, 80, 202, 62, 137];
const contentWidth = columns.reduce((sum, value) => sum + value, 0);
const margin = 36;
const rowHeight = 13;

export function timesheetAttachment(report) {
  const employee = report?.employee;
  if (!employee?.name?.trim() || !employee.code?.trim()) throw new Error("Employee name or ID is missing.");
  if (!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(report.month) || !report.rows?.length) {
    throw new Error("Timesheet data is unavailable for this month.");
  }
  const period = monthFormatter.format(new Date(`${report.month}-01T00:00:00Z`));
  const { name, code } = employee;
  const filename = `Timesheet_${code.replace(/[^a-z0-9_-]/gi, "_")}_${period.replace(" ", "_")}.pdf`;
  return { name, code, period, filename };
}

export async function loadTimesheetAttachment(session, { month, id, version, employeeId, report: selectedReport }) {
  if (!employeeId) throw new Error("An employee profile is required.");
  const latest = await api(session, `/timesheets/mine?month=${encodeURIComponent(month)}`);
  if (latest.employeeId !== employeeId || (id && latest.id !== id) || latest.month !== month) {
    throw new Error("The selected timesheet is unavailable. Reload the month and try again.");
  }
  const historical = version && await api(session, `/timesheets/${id}/revisions/${version}`);
  const report = historical ? historical.snapshot : latest.report;
  const attachment = timesheetAttachment(report);
  if (report.month !== month || report.employee.code !== selectedReport.employee.code
    || report.employee.name !== selectedReport.employee.name) {
    throw new Error("The timesheet details changed. Reopen the email draft and try again.");
  }
  const approved = historical ? historical.actions.some(({ state }) => state === "APPROVED") : latest.state === "APPROVED";
  return { ...attachment, pdf: await createTimesheetPdf(report, attachment, approved) };
}

function wrap(context, text, limit) {
  const lines = [];
  for (const paragraph of String(text ?? "").replace(/\t/g, "    ").split(/\r\n|\n|\r/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (context.measureText(next).width <= limit) { line = next; continue; }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (line && context.measureText(line + character).width > limit) { lines.push(line); line = ""; }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

const hours = (value) => value == null ? "—" : String(Number((value / 60).toFixed(2)));

function drawPage(attachment, approved, number) {
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not generate the PDF.");
  context.scale(scale, scale);
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#10364c";
  context.font = "bold 24px sans-serif";
  context.fillText("Monthly timesheet", margin, 58);
  context.font = "13px sans-serif";
  context.fillText(`${attachment.period} · ${approved ? "Approved" : "Unapproved"}`, margin, 80);
  const name = `${attachment.name} · Employee ID ${attachment.code}`;
  context.font = "11px sans-serif";
  const identity = wrap(context, name, contentWidth);
  identity.forEach((line, index) => context.fillText(line, margin, 101 + index * rowHeight));
  const heading = 103 + identity.length * rowHeight;
  context.fillStyle = "#10364c";
  context.fillRect(margin, heading, contentWidth, 23);
  context.font = "bold 10px sans-serif";
  context.fillStyle = "white";
  let left = margin;
  ["Day", "Date", "Work updates / Task", "Total hours", "Comments"].forEach((label, index) => {
    context.fillText(label, left + 5, heading + 15);
    left += columns[index];
  });
  context.font = "10px sans-serif";
  context.fillStyle = "#334155";
  context.fillText(`Page ${number}`, margin, height - 28);
  return { canvas, context, y: heading + 23 };
}

export async function createTimesheetPdf(report, attachment, approved) {
  const pages = [drawPage(attachment, approved, 1)];
  const nextPage = () => {
    const page = drawPage(attachment, approved, pages.length + 1);
    pages.push(page);
    return page;
  };
  let page = pages[0];
  const bottom = height - 50;
  for (const [index, row] of report.rows.entries()) {
    const values = [
      weekdays.format(new Date(`${row.workDate}T00:00:00Z`)), row.workDate,
      row.taskText ?? (row.tasks.map(({ title }) => title).join("\n") || row.historicalActivity || row.holiday),
      hours(row.totalMinutes ?? row.actualMinutes),
      row.comments ?? [row.historicalComments, ...row.tasks.map(({ remarks }) => remarks)].filter(Boolean).join("\n"),
    ];
    const lines = values.map((value, col) => wrap(page.context, value, columns[col] - 10));
    const length = Math.max(...lines.map((cell) => cell.length));
    for (let offset = 0; offset < length;) {
      let available = Math.floor((bottom - page.y - 8) / rowHeight);
      if (available < 1) {
        page = nextPage();
        available = Math.floor((bottom - page.y - 8) / rowHeight);
      }
      const count = Math.min(available, length - offset);
      const blockHeight = count * rowHeight + 8;
      const { context, y } = page;
      context.fillStyle = index % 2 ? "#f3f6f8" : "white";
      context.fillRect(margin, y, contentWidth, blockHeight);
      context.fillStyle = "#16232d";
      let left = margin;
      for (const [col, cell] of lines.entries()) {
        cell.slice(offset, offset + count).forEach((line, lineIndex) =>
          context.fillText(line, left + 5, y + 13 + lineIndex * rowHeight));
        left += columns[col];
      }
      page.y += blockHeight;
      offset += count;
    }
  }
  if (page.y + 24 > bottom) page = nextPage();
  page.context.fillStyle = "#10364c";
  page.context.font = "bold 11px sans-serif";
  page.context.fillText(`Total hours: ${hours(report.totals.totalMinutes ?? report.totals.actualMinutes)}`, margin, page.y + 19);
  const images = await Promise.all(pages.map(({ canvas }) => new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob?.type === "image/jpeg" ? resolve(blob) : reject(new Error("Could not generate a PDF page.")), "image/jpeg", 0.9);
  })));
  return encodeTimesheetPdf(images);
}

export function encodeTimesheetPdf(images) {
  const parts = [];
  const offsets = [0];
  const encoder = new TextEncoder();
  let length = 0;
  function append(value) {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    parts.push(bytes);
    length += bytes.size ?? bytes.byteLength;
  }
  function object(...values) {
    offsets.push(length);
    append(`${offsets.length - 1} 0 obj\n`);
    values.forEach(append);
    append("\nendobj\n");
  }
  append("%PDF-1.4\n");
  append(Uint8Array.of(37, 226, 227, 207, 211, 10));
  const ids = images.map((_, index) => 3 + index * 3);
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object(`<< /Type /Pages /Count ${images.length} /Kids [${ids.map((id) => `${id} 0 R`).join(" ")}] >>`);
  for (const [index, image] of images.entries()) {
    const id = ids[index];
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${id + 1} 0 R /Resources << /XObject << /PageImage ${id + 2} 0 R >> >> >>`);
    const content = `q ${width} 0 0 ${height} 0 0 cm /PageImage Do Q\n`;
    object(`<< /Length ${content.length} >>\nstream\n${content}endstream`);
    object(`<< /Type /XObject /Subtype /Image /Width ${width * scale} /Height ${height * scale} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,
      image, "\nendstream");
  }
  const start = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
