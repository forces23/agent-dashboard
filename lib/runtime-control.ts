export type RuntimeErrorCode = "aborted" | "timeout" | "provider" | "internal";

export function timeoutMs(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function combinedAbortSignal(parent: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return parent ? AbortSignal.any([parent, timeout]) : timeout;
}

export function runtimeCancellation(parent: AbortSignal | undefined, timeoutMs: number): {
  signal: AbortSignal;
  cancel: () => void;
} {
  const controller = new AbortController();
  const parentSignal = parent ? AbortSignal.any([parent, controller.signal]) : controller.signal;
  return {
    signal: combinedAbortSignal(parentSignal, timeoutMs),
    cancel: () => controller.abort(new DOMException("response stream cancelled", "AbortError")),
  };
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
    || error instanceof Error && error.name === "AbortError";
}

export function errorCode(error: unknown): RuntimeErrorCode {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (isAbortError(error)) return "aborted";
  return "provider";
}

export function errorMessage(error: unknown): string {
  const code = errorCode(error);
  if (code === "timeout") return "Provider timed out before completing the request.";
  if (code === "aborted") return "Request stopped by the user.";
  return error instanceof Error ? error.message : String(error);
}
