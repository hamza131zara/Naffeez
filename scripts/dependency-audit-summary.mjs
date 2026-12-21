import { readFileSync } from "node:fs";

const path = process.argv[2];
const label = process.argv[3] || "all dependencies";
if (!path) {
  console.error("Usage: node scripts/dependency-audit-summary.mjs <audit-json> [scope]");
  process.exit(2);
}

let audit;
try {
  audit = JSON.parse(readFileSync(path, "utf8"));
} catch (error) {
  console.error("Unable to read npm audit JSON:", error instanceof Error ? error.message : String(error));
  process.exit(2);
}

const totals = audit.metadata?.vulnerabilities || {};
console.log("\\n=== npm audit: " + label + " ===");
console.log(JSON.stringify(totals, null, 2));
for (const [name, issue] of Object.entries(audit.vulnerabilities || {})) {
  console.log("\\n--- " + name + " ---");
  console.log(JSON.stringify({
    severity: issue.severity,
    isDirect: issue.isDirect,
    range: issue.range,
    via: (issue.via || []).map((entry) => typeof entry === "string" ? entry : ({
      title: entry.title,
      url: entry.url,
      range: entry.range,
      severity: entry.severity,
      cwe: entry.cwe,
      cvss: entry.cvss
    })),
    effects: issue.effects,
    nodes: issue.nodes,
    fixAvailable: issue.fixAvailable
  }, null, 2));
}
console.log("\\nAudit exit code:", audit.error ? audit.error.code : (totals.total ? 1 : 0));
