"use client";

import Image from "next/image";
import { Textarea } from "@appica/ui-react/textarea";

interface IntakeStageProps {
  ready: boolean;
  text: string;
  onText: (value: string) => void;
  onRead: (value: string) => void;
}

export function IntakeStage({ ready, text, onText, onRead }: IntakeStageProps) {
  return <>
    <div className="cinema-art">
      <Image alt="" src="/coast.webp" fill unoptimized preload className="object-cover" />
    </div>
    <h1 className="cinema-title book-type">从小说到剧本。</h1>
    <footer className="agent-dock" aria-busy={!ready}>
      <div className="agent-column agent-composer">
        <Textarea aria-keyshortcuts="Enter" aria-label="小说原文" rows={1} className="field-sizing-content min-w-0"
          autoComplete="off" name="manuscript" disabled={!ready} value={text} onChange={event => onText(event.target.value)}
          onPaste={event => {
            const value = event.clipboardData.getData("text/plain");
            if (!text.trim() && value.trim()) { event.preventDefault(); onRead(value); }
          }}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault(); onRead(text);
            }
          }} placeholder={ready ? "粘贴小说原文，或将文件拖入画面…" : "正在打开工作区…"} />
      </div>
    </footer>
  </>;
}
