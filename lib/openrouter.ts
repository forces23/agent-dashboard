const BASE = "https://openrouter.ai/api/v1";

export async function listModels() {
  const res = await fetch(`${BASE}/models`, {
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`OpenRouter /models failed: ${res.status}`);
  return res.json();
}

export async function chat(model: string, messages: unknown[], stream = false) {
  return fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, messages, stream, usage: { include: true } }),
  });
}
