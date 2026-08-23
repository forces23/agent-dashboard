import { escalate, resolve } from "./router";

export function nextAgentAttempt({ category, manualModel, meaningfulOutput, attemptedModels }: {
  category: string | undefined;
  manualModel: boolean;
  meaningfulOutput: boolean;
  attemptedModels: string[];
}): { category: string; model: string } | null {
  if (!category || manualModel || meaningfulOutput) return null;
  const nextCategory = escalate(category);
  if (!nextCategory) return null;
  const model = resolve(nextCategory).model;
  if (!model || attemptedModels.includes(model)) return null;
  return { category: nextCategory, model };
}
