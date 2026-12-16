"use client";

import { useState } from "react";
import { Button } from "@appica/ui-react/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@appica/ui-react/dialog";
import { Field, FieldLabel } from "@appica/ui-react/field";
import { Input } from "@appica/ui-react/input";
import { Textarea } from "@appica/ui-react/textarea";
import type { WorkspaceFormValues } from "../features/workspace/form";

interface SourceDrawerProps {
  draft: WorkspaceFormValues;
  mode: "source" | "settings";
  onClose: () => void;
  onSave: (draft: WorkspaceFormValues) => void;
}

export function SourceDrawer({ draft, mode, onClose, onSave }: SourceDrawerProps) {
  const [values, setValues] = useState(draft);
  const source = mode === "source";
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent closeLabel="关闭" className={source ? "w-full max-w-3xl" : "w-full max-w-md"}>
        <DialogHeader><DialogTitle>{source ? "小说原文" : "改编设定"}</DialogTitle></DialogHeader>
        <DialogBody className="space-y-4">
          {source ? <Textarea
            aria-label="原文全文" className="h-[50dvh] resize-none text-sm leading-7" placeholder="粘贴小说原文…"
            onChange={e => setValues({ ...values, rawText: e.currentTarget.value })} value={values.rawText}
          /> : <>
            <div className="grid grid-cols-2 gap-4">
              {([['title','作品标题','未命名作品'],['author','作者','可选'],['style','改编风格','标准剧本'],['audience','目标受众','可选']] as const).map(([name, label, placeholder]) => (
                <Field key={name}>
                  <FieldLabel>{label}</FieldLabel>
                  <Input autoComplete="off" name={name} placeholder={placeholder} value={values[name]} onChange={e => setValues({ ...values, [name]: e.currentTarget.value })} />
                </Field>
              ))}
            </div>
            <Field>
              <FieldLabel>补充要求</FieldLabel>
              <Textarea name="notes" rows={3} placeholder="例如，保留原著对白，减少旁白…" value={values.notesText} onChange={e => setValues({ ...values, notesText: e.currentTarget.value })} />
            </Field>
          </>}
        </DialogBody>
        <DialogFooter>
          <Button onClick={onClose} variant="ghost">取消</Button>
          <Button disabled={source && !values.rawText.trim()} onClick={() => onSave(values)}>完成</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
