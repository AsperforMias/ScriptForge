"use client";

import { Button } from "@appica/ui-react/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@appica/ui-react/dropdown-menu";
import { useTheme } from "@appica/ui-react/hooks/use-theme";
import { Tabs, TabsList, TabsTrigger } from "@appica/ui-react/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@appica/ui-react/tooltip";
import {
  Book2,
  Code,
  Download,
  Moon,
  Movie,
  Network,
  Plus,
  Refresh,
  Script,
  Sun,
  Upload,
} from "@appica/icons-react";
import type { StudioTab } from "./result-panel";

interface StudioHeaderProps {
  projectTitle: string;
  hasScreenplay: boolean;
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  hydrated: boolean;
  saveStatus: "idle" | "saved";
  isRunning: boolean;
  hasDocument: boolean;
  hasOriginal: boolean;
  onOpenSource: () => void;
  onExport: () => void;
  onImport: () => void;
  onResetOriginal: () => void;
  onNewProject: () => void;
}

export function StudioHeader({
  projectTitle,
  hasScreenplay,
  activeTab,
  onTabChange,
  hydrated,
  saveStatus,
  isRunning,
  hasDocument,
  hasOriginal,
  onOpenSource,
  onExport,
  onImport,
  onResetOriginal,
  onNewProject,
}: StudioHeaderProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <header className="sticky top-0 z-30 shrink-0 border-b border-border-muted bg-background-soft backdrop-blur-md">
      <div className="mx-auto grid h-13 w-full max-w-screen-2xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4">
        {/* Left: Brand & Project */}
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-foreground-intense text-background">
              <Movie className="size-4" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-foreground-intense">
              ScriptForge
            </span>
          </div>

          {hasScreenplay ? (
            <>
              <span className="text-border-emphasis">/</span>
              <span className="max-w-44 truncate text-sm font-medium text-foreground">
                {projectTitle || "未命名剧本"}
              </span>
            </>
          ) : null}
        </div>

        {/* Center: Primary View Switcher */}
        <div className="flex items-center justify-center">
          {hasScreenplay ? (
            <Tabs
              onValueChange={(value) => {
                if (value === "script" || value === "graph" || value === "text") {
                  onTabChange(value);
                }
              }}
              value={activeTab}
              variant="pill"
            >
              <TabsList>
                <TabsTrigger value="script">
                  <Script className="me-1.5 size-3.5" />
                  剧本
                </TabsTrigger>
                <TabsTrigger value="graph">
                  <Network className="me-1.5 size-3.5" />
                  关系图谱
                </TabsTrigger>
                <TabsTrigger value="text">
                  <Code className="me-1.5 size-3.5" />
                  文本
                </TabsTrigger>
              </TabsList>
            </Tabs>
          ) : null}
        </div>

        {/* Right: Explicit Actions */}
        <div className="flex items-center justify-end gap-1.5">
          {hydrated && saveStatus === "saved" ? (
            <span
              aria-label="已自动保存"
              className="me-1 hidden items-center gap-1.5 text-xs text-foreground-muted md:flex"
            >
              <span className="size-1.5 rounded-full bg-success" />
              已保存
            </span>
          ) : null}

          {hasScreenplay ? (
            <>
              <Button onClick={onOpenSource} size="sm" type="button" variant="outline">
                <Book2 data-icon="start" />
                源文
              </Button>
              <Button
                disabled={!hasDocument || isRunning}
                onClick={onExport}
                size="sm"
                type="button"
                variant="ghost"
              >
                <Download data-icon="start" />
                导出
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button size="sm" type="button" variant="ghost" />}
                >
                  更多
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem disabled={isRunning} onClick={onImport}>
                    <Upload className="me-2 size-4" />
                    导入剧本
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={!hasOriginal || isRunning}
                    onClick={onResetOriginal}
                  >
                    <Refresh className="me-2 size-4" />
                    恢复初稿
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem disabled={isRunning} onClick={onNewProject}>
                    <Plus className="me-2 size-4" />
                    新建作品
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="切换明暗主题"
                  onClick={() => setTheme(isDark ? "light" : "dark")}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                />
              }
            >
              {isDark ? <Sun /> : <Moon />}
            </TooltipTrigger>
            <TooltipContent>{isDark ? "切换浅色" : "切换深色"}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
