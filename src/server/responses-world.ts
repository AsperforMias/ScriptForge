import type { Api, JsonObject, Model } from "@earendil-works/pi-ai";
import type {
  AssistantMessage,
  LLMRequest,
  Messages,
  ToolCall,
  ToolInfo,
  ToolResult,
  World,
} from "agent-loop-dsl/src/core/types";
import { GenerationError } from "./errors";

export interface AgentToolHandler {
  info: ToolInfo;
  run: (args: JsonObject) => Promise<{ text: string; isError?: boolean }> | { text: string; isError?: boolean };
}

export interface ResponsesWorldOptions {
  baseURL: string;
  model: string;
  apiKey: string;
  handlers: AgentToolHandler[];
  onToolStart?: (call: ToolCall) => void;
  onToolEnd?: (call: ToolCall, result: { text: string; isError: boolean }) => void;
}

function contentText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .map((part) => {
      if (typeof part !== "object" || part === null || !("text" in part)) {
        return "";
      }
      return typeof part.text === "string" ? part.text : "";
    })
    .join("");
}

function toResponsesInput(messages: Messages): unknown[] {
  const input: unknown[] = [];
  for (const message of messages) {
    const m = message as unknown as {
      role: string;
      content?: unknown;
      summary?: string;
      toolCallId?: string;
      toolName?: string;
    };

    if (m.role === "system") {
      continue;
    }
    if (m.role === "user") {
      input.push({ role: "user", content: contentText(m.content) });
      continue;
    }
    if (m.role === "assistant" && Array.isArray(m.content)) {
      const texts: string[] = [];
      for (const part of m.content as unknown[]) {
        if (typeof part !== "object" || part === null) {
          continue;
        }
        const p = part as { type?: string; text?: string; id?: string; name?: string; arguments?: unknown; argumentsError?: string };
        if (p.type === "text" && typeof p.text === "string" && p.text.trim()) {
          texts.push(p.text);
        } else if (p.type === "toolCall" && typeof p.name === "string") {
          input.push({
            type: "function_call",
            call_id: p.id,
            name: p.name,
            arguments: p.argumentsError ?? JSON.stringify(p.arguments ?? {}),
          });
        }
      }
      if (texts.length > 0) {
        input.push({ role: "assistant", content: texts.join("\n") });
      }
      continue;
    }
    if (m.role === "toolResult") {
      input.push({
        type: "function_call_output",
        call_id: m.toolCallId,
        output: contentText(m.content),
      });
      continue;
    }
    if (m.role === "compactionSummary" || m.role === "branchSummary") {
      input.push({ role: "user", content: m.summary ?? "" });
      continue;
    }
    if (m.role === "custom") {
      input.push({ role: "user", content: contentText(m.content) });
    }
  }
  return input;
}

function parseAssistantReply(
  body: unknown,
  model: string,
): AssistantMessage {
  const response = body as {
    output?: {
      type?: string;
      id?: string;
      call_id?: string;
      name?: string;
      arguments?: string;
      content?: { type?: string; text?: string; refusal?: string }[];
    }[];
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      total_tokens?: number;
      input_tokens_details?: { cached_tokens?: number };
    };
  };

  const textParts: string[] = [];
  const calls: ToolCall[] = [];
  for (const item of response.output ?? []) {
    if (item.type === "message") {
      for (const part of item.content ?? []) {
        if (part.type === "output_text" && typeof part.text === "string") {
          textParts.push(part.text);
        } else if (part.type === "refusal" && typeof part.refusal === "string") {
          throw new GenerationError(`模型拒绝生成：${part.refusal}`);
        }
      }
      continue;
    }
    if (item.type === "function_call") {
      let args: JsonObject = {};
      let argumentsError: string | undefined;
      try {
        const parsed: unknown = JSON.parse(item.arguments ?? "{}");
        if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
          args = parsed as JsonObject;
        } else {
          argumentsError = "tool arguments must be a JSON object";
        }
      } catch (error) {
        argumentsError = error instanceof Error ? error.message : "invalid tool arguments";
      }
      calls.push({
        type: "toolCall",
        id: item.call_id ?? item.id ?? `call_${calls.length + 1}`,
        name: item.name ?? "",
        arguments: args,
        ...(argumentsError ? { argumentsError } : {}),
      });
    }
  }

  if (textParts.length === 0 && calls.length === 0) {
    throw new GenerationError("Responses API 没有返回文本或工具调用");
  }

  const inputTokens = response.usage?.input_tokens ?? 0;
  const outputTokens = response.usage?.output_tokens ?? 0;
  const cacheRead = response.usage?.input_tokens_details?.cached_tokens ?? 0;

  return {
    role: "assistant",
    content: [
      ...(textParts.length > 0 ? [{ type: "text" as const, text: textParts.join("\n") }] : []),
      ...calls,
    ],
    api: "openai-responses",
    provider: "openai",
    model,
    usage: {
      input: inputTokens,
      output: outputTokens,
      cacheRead,
      cacheWrite: 0,
      totalTokens: response.usage?.total_tokens ?? inputTokens + outputTokens,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
    },
    stopReason: calls.length > 0 ? "toolUse" : "stop",
    timestamp: Date.now(),
  };
}

export function createResponsesWorld(options: ResponsesWorldOptions): World {
  const { baseURL, model, apiKey, handlers, onToolStart, onToolEnd } = options;
  const tools = handlers.map((handler) => handler.info);
  const modelInfo: Model<Api> = {
    id: model,
    name: model,
    api: "openai-responses",
    provider: "openai",
    baseUrl: baseURL,
    input: ["text"],
    reasoning: false,
    contextWindow: 128_000,
    maxTokens: 8_192,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  };

  return {
    model: modelInfo,
    tools,

    async llm(req: LLMRequest, signal?: AbortSignal) {
      const body: Record<string, unknown> = {
        model,
        instructions: req.system,
        input: toResponsesInput(req.messages),
      };
      if (req.tools && req.tools.length > 0) {
        body.tools = req.tools.map((tool) => ({
          type: "function",
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        }));
        if (req.options?.toolChoice === "none") {
          body.tool_choice = "none";
        }
      }
      if (req.options?.maxTokens) {
        body.max_output_tokens = req.options.maxTokens;
      }

      const response = await fetch(`${baseURL.replace(/\/+$/, "")}/responses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal,
      });

      const payload = await response.text();
      if (!response.ok) {
        console.error("Responses API error", response.status, payload);
        throw new GenerationError(`AI 服务返回 ${response.status}`, 502);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(payload);
      } catch {
        throw new GenerationError("AI 服务返回了无法解析的 JSON", 502);
      }
      return parseAssistantReply(parsed, model);
    },

    async tool(call: ToolCall, _ctx): Promise<ToolResult> {
      onToolStart?.(call);
      const handler = handlers.find((item) => item.info.name === call.name);
      if (!handler) {
        const text = `未知工具: ${call.name}`;
        onToolEnd?.(call, { text, isError: true });
        return {
          role: "toolResult",
          toolCallId: call.id,
          toolName: call.name,
          content: [{ type: "text", text }],
          isError: true,
          timestamp: Date.now(),
        };
      }

      try {
        const result = await handler.run(call.arguments);
        const isError = Boolean(result.isError);
        onToolEnd?.(call, { text: result.text, isError });
        return {
          role: "toolResult",
          toolCallId: call.id,
          toolName: call.name,
          content: [{ type: "text", text: result.text }],
          isError,
          timestamp: Date.now(),
        };
      } catch (error) {
        const text = error instanceof Error ? error.message : "工具执行失败";
        onToolEnd?.(call, { text, isError: true });
        return {
          role: "toolResult",
          toolCallId: call.id,
          toolName: call.name,
          content: [{ type: "text", text }],
          isError: true,
          timestamp: Date.now(),
        };
      }
    },

    async readFile() {
      return undefined;
    },
  };
}
