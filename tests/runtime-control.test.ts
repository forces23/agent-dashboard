import { describe, expect, it } from "vitest";
import { combinedAbortSignal, errorCode, isAbortError, runtimeCancellation, timeoutMs } from "../lib/runtime-control";

describe("runtime cancellation and timeouts", () => {
  it("propagates user cancellation into the provider signal", () => {
    const parent = new AbortController();
    const signal = combinedAbortSignal(parent.signal, 10_000);
    expect(signal.aborted).toBe(false);
    parent.abort(new DOMException("user stopped", "AbortError"));
    expect(signal.aborted).toBe(true);
    expect(isAbortError(signal.reason)).toBe(true);
    expect(errorCode(signal.reason)).toBe("aborted");
  });

  it("aborts stalled work after the configured timeout", async () => {
    const signal = combinedAbortSignal(undefined, 5);
    await new Promise((resolve) => setTimeout(resolve, 15));
    expect(signal.aborted).toBe(true);
    expect(errorCode(signal.reason)).toBe("timeout");
  });

  it("lets a response-stream cancellation abort provider work", () => {
    const runtime = runtimeCancellation(undefined, 10_000);
    runtime.cancel();
    expect(runtime.signal.aborted).toBe(true);
    expect(errorCode(runtime.signal.reason)).toBe("aborted");
  });

  it("falls back for invalid timeout configuration", () => {
    expect(timeoutMs(undefined, 15_000)).toBe(15_000);
    expect(timeoutMs("not-a-number", 15_000)).toBe(15_000);
    expect(timeoutMs("-1", 15_000)).toBe(15_000);
    expect(timeoutMs("2500", 15_000)).toBe(2_500);
  });
});
