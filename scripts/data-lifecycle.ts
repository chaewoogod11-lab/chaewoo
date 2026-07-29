import { runDataLifecycle } from "../src/features/lifecycle/repository";

const apply = process.argv.includes("--apply");
if (
  apply &&
  process.env.NODE_ENV === "production" &&
  process.env.DATA_LIFECYCLE_APPLY_CONFIRMATION !==
    "I_UNDERSTAND_THIS_ANONYMIZES_DATA"
) {
  throw new Error("PRODUCTION_LIFECYCLE_CONFIRMATION_REQUIRED");
}
async function main() {
  const result = await runDataLifecycle({ apply });
  console.log(JSON.stringify(result, null, 2));
}

void main();
