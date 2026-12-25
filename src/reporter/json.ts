import path from "node:path";
import type { ScanReport } from "../scanner/scan-project.js";

export function formatJsonReport(report: ScanReport): string {
  const normalized = {
    ...report,
    filesScanned: report.filesScanned.map((file) =>
      (path.relative(report.cwd, file) || file).replace(/\\/g, "/"),
    ),
    hints: report.hints.map((hint) => ({
      ...hint,
      location: {
        ...hint.location,
        file: (path.relative(report.cwd, hint.location.file) || hint.location.file).replace(
          /\\/g,
          "/",
        ),
      },
    })),
  };

  return JSON.stringify(normalized, null, 2);
}
