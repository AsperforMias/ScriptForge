import type { AgentStreamEvent, GenerateRequest, GenerateResponse } from "../types/api";

export async function streamScreenplay(
  payload: GenerateRequest,
  options: {
    signal?: AbortSignal;
    onEvent?: (event: AgentStreamEvent) => void;
  } = {},
): Promise<GenerateResponse> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(payload),
    signal: options.signal,
  }).catch((error: unknown) => {
    if (options.signal?.aborted) throw error;
    throw new Error("无法连接改编服务，请检查网络和服务是否已启动后重试。", { cause: error });
  });

  if (!response.ok) {
    let message = "生成失败";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    const body = (await response.json()) as GenerateResponse;
    options.onEvent?.({ type: "done", response: body });
    return body;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResponse: GenerateResponse | null = null;

  const flushChunk = (rawBlock: string) => {
    const lines = rawBlock.split(/\r?\n/);
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) return;
    const event = JSON.parse(dataLines.join("\n")) as AgentStreamEvent;
    options.onEvent?.(event);
    if (event.type === "done") {
      finalResponse = event.response;
    } else if (event.type === "error") {
      throw new Error(event.message);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const block = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      if (block.trim()) {
        flushChunk(block);
      }
      separatorIndex = buffer.indexOf("\n\n");
    }
  }

  if (buffer.trim()) {
    flushChunk(buffer);
  }

  if (!finalResponse) {
    throw new Error("改编连接已中断，请重新提交。");
  }
  return finalResponse;
}
