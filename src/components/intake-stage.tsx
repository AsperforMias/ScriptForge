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
  return <div className="intake" aria-busy={!ready}>
    <section>
      <div className="intake-print">
        <Image alt="" src="/landscape.webp" fill unoptimized preload className="object-cover" />
      </div>
      <h1 className="book-type">从小说开始</h1>
      <div className="manuscript-input">
        <Textarea aria-keyshortcuts="Enter" aria-label="小说原文" rows={1} className="field-sizing-content"
          autoComplete="off" name="manuscript" disabled={!ready} value={text} onChange={event => onText(event.target.value)}
          onPaste={event => {
            const value = event.clipboardData.getData("text/plain");
            if (!text.trim() && value.trim()) { event.preventDefault(); onRead(value); }
          }}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault(); onRead(text);
            }
          }} placeholder={ready ? "粘贴原文或拖入文件，输入后按回车打开…" : "正在打开工作区…"} />
      </div>
    </section>
  </div>;
}
