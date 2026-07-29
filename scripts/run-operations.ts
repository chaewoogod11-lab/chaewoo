import { runOperationalJobs } from "../src/features/operations/repository";

async function main() {
  const result = await runOperationalJobs();
  console.log(JSON.stringify(result, null, 2));
}

void main();
