import type { GenerateRequest, GenerateResponse } from "@/types/api";
import type { ScreenplayDocument } from "@/types/screenplay";
import { GenerationError } from "./errors";
import { runScreenplayAgent } from "./screenplay-agent";

export { GenerationError };

function buildDocument(
  req: GenerateRequest,
  draft: Pick<ScreenplayDocument, "entities" | "relations" | "scenes"> & {
    chapters: GenerateRequest["source"]["chapters"];
  },
): ScreenplayDocument {
  const chapters = draft.chapters.length > 0 ? draft.chapters : req.source.chapters;
  return {
    version: "1.0",
    source: {
      title: req.source.title,
      author: req.source.author || undefined,
      language: "zh-CN",
      chapter_count: chapters.length,
      chapters: chapters.map((chapter, index) => ({
        index: index + 1,
        title: chapter.title,
      })),
    },
    adaptation: {
      style: req.adaptation.style,
      audience: req.adaptation.audience || undefined,
      notes: req.adaptation.notes,
    },
    entities: draft.entities,
    relations: draft.relations,
    scenes: draft.scenes,
  };
}

export async function generateScreenplay(req: GenerateRequest): Promise<GenerateResponse> {
  try {
    const result = await runScreenplayAgent(req);
    return {
      screenplay: buildDocument(req, result),
      agent: result.trace,
    };
  } catch (error) {
    if (error instanceof GenerationError) {
      throw error;
    }
    throw new GenerationError(error instanceof Error ? error.message : "Agent 运行失败", 502);
  }
}
