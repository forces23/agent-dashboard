const BASE = "https://openrouter.ai/api/v1";

export async function listModels() {
  const res = await fetch(`${BASE}/models`, {
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`OpenRouter /models failed: ${res.status}`);
  return res.json();
}
