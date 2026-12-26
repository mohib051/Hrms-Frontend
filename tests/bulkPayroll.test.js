import assert from "node:assert/strict";
import test from "node:test";
import { employeePayslips, payslipMonth, uploadIssue } from "../src/work/bulkPayroll.js";

test("detects twelve months from filenames with a name prefix", () => {
  for (let index = 1; index <= 12; index++) {
    const month = `2026-${String(index).padStart(2, "0")}`;
    assert.equal(payslipMonth(`jack-${month}.pdf`), month);
  }
  assert.equal(payslipMonth("jack-smith-2026-10.PDF"), "2026-10");
  assert.equal(payslipMonth("jack-2026-13.pdf"), "");
  assert.equal(payslipMonth("jack.pdf"), "");
});

test("checks all pages for existing drafts and requires explicit replacement", async () => {
  const existing = await employeePayslips(async (path) => {
    assert.match(path, /employeeId=e1/);
    return path.includes("cursor=")
      ? { items: [{ payMonth: "2026-11", revisions: [{ status: "READY" }] }] }
      : { items: [{ payMonth: "2026-10", revisions: [{ status: "PUBLISHED", revision: 1 }] }], nextCursor: "next" };
  }, "e1");
  const row = { id: "one", month: "2026-10", file: { name: "jack-2026-10.pdf", size: 100 } };
  const check = (changes, others = []) => uploadIssue({ ...row, ...changes }, others, existing, "2026-12", 5 * 1024 * 1024);
  assert.match(check({}), /replacement/);
  assert.equal(check({ replace: true }), "");
  assert.match(check({ month: "2026-11" }), /draft/);
  assert.match(check({ month: "2027-01" }), /Future/);
  assert.match(check({}, [{ ...row, id: "two" }]), /Duplicate/);
  assert.match(check({ file: { ...row.file, size: 6 * 1024 * 1024 } }), /5 MiB/);
});
