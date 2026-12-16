interface TomlEditorProps {
  errorMessage?: string;
  hasEditedChanges?: boolean;
  isLoading?: boolean;
  originalTomlText?: string;
  parseError?: string;
  onChange: (nextValue: string) => void;
  tomlText: string;
}

export function TomlEditor({
  tomlText,
  onChange,
  isLoading,
  hasEditedChanges,
  originalTomlText,
  parseError,
  errorMessage,
}: TomlEditorProps) {
  const hasToml = tomlText.trim().length > 0;
  const lineCount = hasToml ? tomlText.split(/\r?\n/).length : 0;
  const characterCount = tomlText.length;
  const stateCopy = (() => {
    if (errorMessage) {
      return { tone: "error", title: "生成失败", description: errorMessage };
    }
    if (isLoading) {
      return { tone: "info", title: "正在生成剧本初稿", description: "生成完成后 TOML 会显示在这里。" };
    }
    return { tone: "neutral", title: "等待剧本初稿", description: "这里会显示可编辑的 TOML 结果，方便继续微调、复制和导出。" };
  })();

  return (
    <section className="panel-section" aria-labelledby="toml-editor-heading">
      <div className="section-heading">
        <div>
          <h3 id="toml-editor-heading">TOML 剧本初稿</h3>
          <p>用 TOML 编辑剧本结构，随时复制或导出。</p>
        </div>
        <span className="section-tag">可编辑文本</span>
      </div>
      {hasToml ? (
        <div className="editor-metadata" aria-label="TOML draft metadata">
          <span className={`editor-metadata__badge ${hasEditedChanges ? "editor-metadata__badge--edited" : "editor-metadata__badge--clean"}`}>
            {hasEditedChanges ? "含本地修改" : "与生成初稿一致"}
          </span>
          <span>行数 {lineCount}</span>
          <span>字符 {characterCount}</span>
          {originalTomlText ? <span>初稿字符 {originalTomlText.length}</span> : null}
        </div>
      ) : null}
      {parseError ? <p className="inline-error">TOML 解析失败：{parseError}</p> : null}
      {!hasToml ? (
        <div className={`editor-state editor-state--${stateCopy.tone} editor-state--scroll`}>
          <strong>{stateCopy.title}</strong>
          <p>{stateCopy.description}</p>
        </div>
      ) : null}
      <textarea
        className="toml-editor"
        onChange={(event) => onChange(event.target.value)}
        placeholder={hasToml ? "在这里继续微调 TOML 剧本初稿。" : stateCopy.title}
        readOnly={!hasToml}
        value={tomlText}
      />
    </section>
  );
}
