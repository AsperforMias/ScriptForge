import { NextResponse } from "next/server";
import { GenerationError, generateScreenplay } from "@/server/generate";
import type { GenerateRequest } from "@/types/api";

export const runtime = "nodejs";

function readRequest(body: unknown): GenerateRequest {
  if (typeof body !== "object" || body === null) {
    throw new Error("请求体必须是 JSON 对象");
  }
  const req = body as GenerateRequest;
  if (!req.source || !Array.isArray(req.source.chapters) || req.source.chapters.length < 3) {
    throw new Error("至少需要 3 个章节");
  }
  if (!req.source.title?.trim() || !req.adaptation?.style?.trim()) {
    throw new Error("作品标题和改编风格不能为空");
  }
  if (req.source.chapters.some((chapter) => !chapter.title?.trim() || !chapter.content?.trim())) {
    throw new Error("章节标题和正文不能为空");
  }
  if (req.project && (!Array.isArray(req.project.characters) || !Array.isArray(req.project.locations) || !Array.isArray(req.project.scenes))) {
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

  try {
    const result = await generateScreenplay(req);
    return NextResponse.json(result);
  } catch (error) {
    const status = error instanceof GenerationError ? error.status : 500;
    const message = error instanceof Error ? error.message : "生成失败";
    console.error("generate failed", error);
    return NextResponse.json({ error: message }, { status });
  }
}
