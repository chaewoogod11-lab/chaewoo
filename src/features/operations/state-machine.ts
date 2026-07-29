export type OperationalJobStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "dead";

export function afterJobFailure(input: {
  attempts: number;
  maxAttempts: number;
}): "failed" | "dead" {
  return input.attempts >= input.maxAttempts ? "dead" : "failed";
}

export function retryDelayMs(attempts: number): number {
  const minutes = Math.min(60, 2 ** Math.max(0, attempts - 1));
  return minutes * 60 * 1000;
}
