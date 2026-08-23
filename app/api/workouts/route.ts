import { NextRequest, NextResponse } from "next/server";
import { privacySettingsSchema, startWorkoutSchema, defaultAmrapTemplate } from "@/lib/workout-contracts";
import { workouts } from "@/lib/workout-repository";
import { readValidatedJson } from "@/lib/api-contracts";

export const runtime = "nodejs";
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  const repo = workouts();
  repo.applyRetention();
  return NextResponse.json({
    template: defaultAmrapTemplate,
    active: repo.getActiveWorkout(),
    summary: repo.summary(),
    privacy: repo.getPrivacySettings(),
  }, { headers: privateHeaders });
}

export async function POST(request: NextRequest | Request) {
  const parsed = await readValidatedJson(request, startWorkoutSchema);
  if (!parsed.ok) return parsed.response;
  const repo = workouts();
  if (repo.getActiveWorkout()) return NextResponse.json({ error: "Finish or stop the active workout first." }, { status: 409 });
  const workout = repo.createWorkout({ id: parsed.data.id ?? crypto.randomUUID(), templateId: parsed.data.templateId });
  return NextResponse.json({ workout }, { status: 201, headers: privateHeaders });
}

export async function PATCH(request: NextRequest | Request) {
  const parsed = await readValidatedJson(request, privacySettingsSchema);
  if (!parsed.ok) return parsed.response;
  const repo = workouts();
  let privacy;
  try {
    privacy = repo.updatePrivacySettings(parsed.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Privacy settings update conflicted.";
    return NextResponse.json({ error: message }, { status: 409, headers: privateHeaders });
  }
  repo.applyRetention();
  return NextResponse.json({ privacy }, { headers: privateHeaders });
}
