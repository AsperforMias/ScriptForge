import type { GenerateRequest, GenerateResponse } from "../types/api";

export async function generateScreenplay(payload: GenerateRequest): Promise<GenerateResponse> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = (await response.json()) as GenerateResponse & { error?: string };
  if (!response.ok) {
    throw new Error(body.error || "生成失败");
  }
  return body;
}
