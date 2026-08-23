import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dir = mkdtempSync(join(tmpdir(), "agent-os-workout-routes-"));
const id = crypto.randomUUID();
let collection: typeof import("../app/api/workouts/route");
let item: typeof import("../app/api/workouts/[id]/route");

beforeAll(async () => {
  process.env.WORKOUT_DB_PATH = join(dir, "workouts.sqlite");
  collection = await import("../app/api/workouts/route");
  item = await import("../app/api/workouts/[id]/route");
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const jsonRequest = (url: string, method: string, body: unknown) => new Request(url, {
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

describe("workout routes", () => {
  it("returns template, active state, history summary, and private cache headers", async () => {
    const response = await collection.GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(body.template.id).toBe("amrap-20");
    expect(body.active).toBeNull();
    expect(body.privacy.includeInAgentContext).toBe(false);
  });

  it("starts at most one active workout and validates unknown fields", async () => {
    const invalid = await collection.POST(jsonRequest("http://localhost/api/workouts", "POST", { templateId: "amrap-20", extra: true }));
    expect(invalid.status).toBe(400);

    const created = await collection.POST(jsonRequest("http://localhost/api/workouts", "POST", { templateId: "amrap-20", id }));
    expect(created.status).toBe(201);
    const duplicate = await collection.POST(jsonRequest("http://localhost/api/workouts", "POST", { templateId: "amrap-20" }));
    expect(duplicate.status).toBe(409);
  });

  it("persists status, progress, substitutions, and completion reflection", async () => {
    const params = Promise.resolve({ id });
    const initial = await (await item.GET(new Request(`http://localhost/api/workouts/${id}`), { params })).json();
    const activeResponse = await item.PATCH(jsonRequest(`http://localhost/api/workouts/${id}`, "PATCH", { action: "status", status: "active", expectedVersion: initial.workout.version }), { params });
    expect(activeResponse.status).toBe(200);
    const active = await activeResponse.json();
    const progress = await item.PATCH(jsonRequest(`http://localhost/api/workouts/${id}`, "PATCH", {
      action: "progress", expectedVersion: active.workout.version, rounds: 2, partialReps: { Crunches: 4 }, substitutions: { "Push-ups": "Knee push-ups" },
    }), { params });
    const progressed = await progress.json();
    expect(progressed.workout.totalReps).toBe(94);

    const completed = await item.PATCH(jsonRequest(`http://localhost/api/workouts/${id}`, "PATCH", {
      action: "complete", expectedVersion: progressed.workout.version, difficulty: 7, notes: "Good control", pain: false,
    }), { params });
    const body = await completed.json();
    expect(body.workout.status).toBe("completed");
    expect(body.workout.substitutions["Push-ups"]).toBe("Knee push-ups");
  });

  it("requires a note when pain is reported and supports privacy consent updates", async () => {
    const missing = await item.PATCH(jsonRequest(`http://localhost/api/workouts/${id}`, "PATCH", {
      action: "complete", expectedVersion: 1, difficulty: 8, notes: "", pain: true,
    }), { params: Promise.resolve({ id }) });
    expect(missing.status).toBe(400);

    const privacy = await collection.PATCH(jsonRequest("http://localhost/api/workouts", "PATCH", {
      includeInAgentContext: true, retentionDays: 90, expectedVersion: 1,
    }));
    expect((await privacy.json()).privacy).toEqual({ includeInAgentContext: true, retentionDays: 90, version: 2 });
    const stale = await collection.PATCH(jsonRequest("http://localhost/api/workouts", "PATCH", {
      includeInAgentContext: false, retentionDays: 30, expectedVersion: 1,
    }));
    expect(stale.status).toBe(409);
  });
});
