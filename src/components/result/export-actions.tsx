import { useRef } from "react";

interface ExportActionsProps {
  canExport: boolean;
  canReset: boolean;
  hasEditedChanges: boolean;
  notice?: {
    tone: "info" | "success" | "error";
    title: string;
    description: string;
  } | null;
  onCopyCurrent: () => void;
  onDownloadToml: () => void;
  onImportToml: (file: File) => void;
  onReset: () => void;
}

export function ExportActions({
  canExport,
  canReset,
  hasEditedChanges,
  notice,
  onCopyCurrent,
  onDownloadToml,
  onImportToml,
  onReset,
}: ExportActionsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <section className="result-toolbar" aria-label="Result actions" aria-labelledby="result-actions-heading">
      <div className="result-toolbar__job">
        <h3 id="result-actions-heading">本次结果</h3>
        <span
          className={`result-toolbar__draft-tag ${
            hasEditedChanges ? "result-toolbar__draft-tag--edited" : "result-toolbar__draft-tag--clean"
          }`}
        >
          {hasEditedChanges ? "当前为本地编辑稿" : "当前为生成初稿"}
        </span>
        <p className="result-toolbar__caption">
          工作区和剧本初稿会自动保存在此浏览器；对外文件统一使用 TOML。
        </p>
      </div>
      <div className="result-toolbar__actions">
        <button className="secondary-button" disabled={!canReset} onClick={onReset} type="button">
          恢复生成初稿
        </button>
        <button className="secondary-button" disabled={!canExport} onClick={onCopyCurrent} type="button">
          复制当前 TOML
        </button>
        <button
          className="secondary-button"
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          导入 TOML
        </button>
        <button className="primary-button" disabled={!canExport} onClick={onDownloadToml} type="button">
          导出 TOML
        </button>
        <input
          accept=".toml,text/plain"
          className="hidden-file-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              onImportToml(file);
            }
            event.target.value = "";
          }}
          ref={fileInputRef}
          type="file"
        />
      </div>
      {notice ? (
        <div className={`result-toolbar__notice status-notice status-notice--${notice.tone} status-notice--scroll`}>
          <strong>{notice.title}</strong>
          <p>{notice.description}</p>
        </div>
      ) : null}
    </section>
  );
}
