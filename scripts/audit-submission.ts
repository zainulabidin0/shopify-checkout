#!/usr/bin/env tsx
import { runComplianceAudit } from "../app/services/compliance.server";

const audit = runComplianceAudit();

console.log("\n=== App Store submission audit ===\n");
for (const check of audit.checks) {
  const icon = check.status === "pass" ? "✓" : check.status === "fail" ? "✗" : "!";
  console.log(`${icon} [${check.status.toUpperCase()}] ${check.label}`);
  console.log(`  ${check.detail}\n`);
}

console.log(
  `Summary: ${audit.summary.passed} passed, ${audit.summary.failed} failed, ${audit.summary.warnings} warnings`,
);
if (audit.summary.ready_for_submission) {
  console.log("\nReady for submission (required checks passed).\n");
  process.exit(0);
} else {
  console.log("\nNot ready — fix failed checks before submitting.\n");
  process.exit(1);
}
