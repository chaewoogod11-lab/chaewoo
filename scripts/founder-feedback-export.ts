import { writeFile } from "node:fs/promises";
import path from "node:path";

import { getDemoAccess } from "../src/features/demo/runtime";
import { exportFounderReviewMarkdown } from "../src/features/founder-review/repository";

async function main() {
  const access = getDemoAccess();
  if (!access.allowed) throw new Error(`DEMO_EXPORT_REFUSED:${access.reason}`);
  const destination = path.resolve("FOUNDER_FEEDBACK.generated.md");
  await writeFile(destination, await exportFounderReviewMarkdown(), {
    encoding: "utf8",
    mode: 0o600,
  });
  console.log(`Founder review export written: ${destination}`);
}

void main();
