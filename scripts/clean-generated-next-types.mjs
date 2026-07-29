import { rm } from "node:fs/promises";
import path from "node:path";

const workspace = path.resolve(process.cwd());
for (const relativePath of [".next/types", ".next/dev/types"]) {
  const target = path.resolve(workspace, relativePath);
  if (!target.startsWith(`${workspace}${path.sep}.next${path.sep}`)) {
    throw new Error("REFUSED_TO_CLEAN_UNSAFE_GENERATED_PATH");
  }
  await rm(target, { recursive: true, force: true });
}
