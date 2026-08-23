import { NextRequest, NextResponse } from "next/server";
import { workoutMutationSchema } from "@/lib/workout-contracts";
import { workouts } from "@/lib/workout-repository";
import { readValidatedJson } from "@/lib/api-contracts";

export const runtime = "nodejs";
const privateHeaders = { "Cache-Control": "private, no-store" };

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest | Request, context: Context) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid workout id." }, { status: 400 });
  const workout = workouts().getWorkout(id);
  if (!workout) return NextResponse.json({ error: "Workout not found." }, { status: 404 });
  return NextResponse.json({ workout }, { headers: privateHeaders });
}

export async function PATCH(request: NextRequest | Request, context: Context) {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Invalid workout id." }, { status: 400 });
  const parsed = await readValidatedJson(request, workoutMutationSchema);
  if (!parsed.ok) return parsed.response;
  const repo = workouts();
  if (!repo.getWorkout(id)) return NextResponse.json({ error: "Workout not found." }, { status: 404 });
  let workout;
  try {
    if (parsed.data.action === "status") workout = repo.setStatus(id, parsed.data.status, undefined, parsed.data.expectedVersion);
    else if (parsed.data.action === "progress") workout = repo.updateProgress(id, parsed.data, undefined, parsed.data.expectedVersion);
    else workout = repo.completeWorkout(id, parsed.data, undefined, parsed.data.expectedVersion);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Workout update conflicted.";
    return NextResponse.json({ error: message }, { status: 409, headers: privateHeaders });
  }
  return NextResponse.json({ workout }, { headers: privateHeaders });
}
