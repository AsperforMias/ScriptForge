import type { ScreenplayDocument } from "../../types/screenplay";
import {
  formatCharacterDescription,
  formatCharacterRole,
  formatInteriorExterior,
  formatLocationDescription,
  formatSceneTime,
} from "../../lib/format";

interface ScreenplaySummaryProps {
  errorMessage?: string;
  isLoading?: boolean;
  screenplay: ScreenplayDocument | null;
}

export function ScreenplaySummary({ screenplay, isLoading, errorMessage }: ScreenplaySummaryProps) {
  if (!screenplay) {
    const stateCopy = (() => {
      if (errorMessage) {
        return { tone: "error", title: "结构摘要载入失败", description: errorMessage };
      }
      if (isLoading) {
        return { tone: "info", title: "正在生成", description: "生成完成后这里会显示角色、地点与场景摘要。" };
      }
      return {
        tone: "neutral",
        title: "暂未生成结构摘要",
        description: "生成成功后，这里会展示角色、地点与场景整理结果，方便快速浏览整份剧本。",
      };
    })();

    return (
      <section className="panel-section" aria-labelledby="screenplay-summary-heading">
        <div className="section-heading">
          <div>
            <h3 id="screenplay-summary-heading">角色、地点与场景</h3>
            <p>先扫一眼规模，再顺着角色、地点和场景卡片快速回看这次改编结果。</p>
          </div>
          <span className="section-tag">概览</span>
        </div>
        <div className={`empty-card empty-card--${stateCopy.tone}`}>
          <strong>{stateCopy.title}</strong>
          <p>{stateCopy.description}</p>
        </div>
      </section>
    );
  }

  const locationsById = new Map(screenplay.locations.map((location) => [location.id, location]));
  const summaryStats = [
    { label: "章节", value: String(screenplay.source.chapter_count), hint: screenplay.source.title },
    { label: "场景", value: String(screenplay.scenes.length), hint: "已整理可拍摄场景" },
    { label: "角色", value: String(screenplay.characters.length), hint: "用于快速回看人物关系" },
    { label: "地点", value: String(screenplay.locations.length), hint: "场景出现的主要地点" },
  ];

  return (
    <section className="panel-section" aria-labelledby="screenplay-summary-heading">
      <div className="section-heading">
        <div>
          <h3 id="screenplay-summary-heading">角色、地点与场景</h3>
          <p>先看整体规模，再回看角色、地点和场景卡片，最后回到 TOML 继续精修。</p>
        </div>
        <span className="section-tag">概览</span>
      </div>

      <div className="summary-overview">
        {summaryStats.map((item) => (
          <article className="summary-overview__card" key={item.label}>
            <span className="summary-overview__label">{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </article>
        ))}
      </div>

      <div className="summary-grid">
        <article className="summary-card">
          <div className="summary-card__heading">
            <h4>角色</h4>
            <span className="section-tag">{screenplay.characters.length} 位</span>
          </div>
          {screenplay.characters.length ? (
            <div className="summary-card__scroll">
              <ul className="summary-list">
                {screenplay.characters.map((character) => {
                  const description = formatCharacterDescription(character.description);
                  return (
                    <li key={character.id}>
                      <div className="summary-list__primary">
                        <strong>{character.name}</strong>
                        <span className="summary-inline-tag">{formatCharacterRole(character.role)}</span>
                      </div>
                      {description ? <small>{description}</small> : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="summary-empty">当前结果还没有单独整理角色信息。</p>
          )}
        </article>

        <article className="summary-card">
          <div className="summary-card__heading">
            <h4>地点</h4>
            <span className="section-tag">{screenplay.locations.length} 处</span>
          </div>
          {screenplay.locations.length ? (
            <div className="summary-card__scroll">
              <ul className="summary-list">
                {screenplay.locations.map((location) => (
                  <li key={location.id}>
                    <div className="summary-list__primary">
                      <strong>{location.name}</strong>
                    </div>
                    <small>{formatLocationDescription(location.description)}</small>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="summary-empty">当前结果还没有单独整理地点信息。</p>
          )}
        </article>
      </div>

      {screenplay.scenes.length ? (
        <div className="scene-stack">
          {screenplay.scenes.map((scene, index) => (
            <article className="scene-card" key={scene.id}>
              <div className="scene-card__header">
                <div>
                  <p className="scene-card__kicker">场景 {index + 1}</p>
                  <h4>{scene.title}</h4>
                </div>
                <div className="scene-card__chips">
                  <span className="chip">来源章节 {scene.source_chapters.join(", ")}</span>
                  <span className="chip">片段 {scene.beats.length}</span>
                </div>
              </div>
              <p className="scene-card__slugline">
                {formatInteriorExterior(scene.slugline.interior_exterior)} ·{" "}
                {locationsById.get(scene.slugline.location_id)?.name || "地点待补充"} ·{" "}
                {formatSceneTime(scene.slugline.time)}
              </p>
              <p>{scene.summary}</p>
              <dl className="scene-card__meta">
                <div>
                  <dt>场景目标</dt>
                  <dd>{scene.objective || "待补充"}</dd>
                </div>
                <div>
                  <dt>后续悬念</dt>
                  <dd>{scene.notes?.open_questions?.[0] || "暂无"}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-card empty-card--neutral">
          <strong>当前结果还没有场景卡片</strong>
          <p>生成成功后，这里会展示按场景整理的摘要内容，帮助你快速回看整份剧本。</p>
        </div>
      )}
    </section>
  );
}
