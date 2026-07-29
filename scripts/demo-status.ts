import { getDemoAccess } from "../src/features/demo/runtime";
import { getFounderDemoStatus } from "../src/features/demo/repository";

async function main() {
  const access = getDemoAccess();
  if (!access.allowed) {
    throw new Error(`DEMO_STATUS_REFUSED:${access.reason}`);
  }

  const status = await getFounderDemoStatus();
  console.log(
    JSON.stringify(
      {
        ...status,
        latestOtps: status.latestOtps.map((otp) => ({
          phoneLastFour: otp.phoneLastFour,
          purpose: otp.purpose,
          expiresAt: otp.expiresAt,
        })),
      },
      null,
      2,
    ),
  );
}

void main();
