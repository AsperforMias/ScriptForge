import { NextResponse } from "next/server";
import { GenerationError, generateScreenplay } from "@/server/generate";
import type { AgentStreamEvent, GenerateRequest } from "@/types/api";

export const runtime = "nodejs";

function readRequest(body: unknown): GenerateRequest {
  if (typeof body !== "object" || body === null) {
    throw new Error("请求体必须是 JSON 对象");
  }
  const req = body as GenerateRequest;
  if (!req.source || !req.adaptation) {
    throw new Error("缺少 source 或 adaptation");
  }
  req.source.title = req.source.title?.trim() || "未命名作品";
  req.adaptation.style = req.adaptation.style?.trim() || "标准剧本";
  req.adaptation.audience = req.adaptation.audience?.trim() || "";
  req.adaptation.notes = Array.isArray(req.adaptation.notes) ? req.adaptation.notes : [];
  const hasRawText = typeof req.source.raw_text === "string" && req.source.raw_text.trim().length > 0;
  const chapters = Array.isArray(req.source.chapters) ? req.source.chapters : [];
  req.source.chapters = chapters;
  if (!hasRawText) {
    if (chapters.length < 3) {
      throw new Error("至少需要 3 个章节，或导入整本 TXT 原文");
    }
    if (chapters.some((chapter) => !chapter.title?.trim() || !chapter.content?.trim())) {
      throw new Error("章节标题和正文不能为空");
    }
  }
  if (
    req.project &&
    (!Array.isArray(req.project.entities) ||
      !Array.isArray(req.project.relations) ||
      !Array.isArray(req.project.scenes))
  ) {
    throw new Error("project 格式无效");
  }
  return req;
}

export async function POST(request: Request) {
  let req: GenerateRequest;
  try {
    req = readRequest(await request.json());
  } catch (error) {
    const message = error instanceof Error ? error.message : "请求体无效";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const wantsStream = request.headers.get("accept")?.includes("text/event-stream") ?? false;
  if (!wantsStream) {
    try {
      const result = await generateScreenplay(req, { signal: request.signal });
      return NextResponse.json(result);
    } catch (error) {
      const status = error instanceof GenerationError ? error.status : 500;
      const message = error instanceof Error ? error.message : "生成失败";
      console.error("generate failed", error);
      return NextResponse.json({ error: message }, { status });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: AgentStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
        }
      };

      try {
        const response = await generateScreenplay(req, {
          signal: request.signal,
          onEvent: send,
        });
        send({ type: "done", response });
      } catch (error) {
        if (!request.signal.aborted) {
          const message = error instanceof Error ? error.message : "生成失败";
          console.error("generate stream failed", error);
          send({ type: "error", message });
        }
      } finally {
        if (!closed) {
          closed = true;
          controller.close();
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
