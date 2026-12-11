import type { ReactNode } from "react";

/**
 * 墨线图标系统 · Inkline
 * ─────────────────────────────────────────────────────────────
 * 为 Markelle（墨纸）单独绘制的按钮图标，不沿用 Feather / Lucide。
 * 视觉语言：
 *   · 18×18 网格、1.5 单位线宽、圆头圆角，缩放后光学重量一致；
 *   · 折角母题：所有「纸/容器」类图形在右上角留一处 45° 折角，
 *     来自稿纸翻角，是全套图标唯一反复出现的手势；
 *   · 气质：安静的墨线，只靠几何关系而非装饰区分对象；
 *   · 无实心块面（仅状态点与 AI 菱形用极小的实心），随时承接 currentColor。
 */

export interface IconProps {
  size?: number;
  className?: string;
}

function Ink({
  size = 18,
  className,
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {children}
    </svg>
  );
}

/* ——— 库 / 目录 / 双链 / 标签 / 检索 / 历史 / 日历 ——— */

export function IconVault(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M5.2 3.2h5.9L14.6 6.7v8.1H5.2a1 1 0 0 1-1-1V4.2a1 1 0 0 1 1-1Z" />
      <path d="M11.1 3.2v3.5h3.5" />
      <path d="M7 7.6v4.6l1.5-1.1 1.5 1.1V7.6" />
    </Ink>
  );
}

export function IconToc(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.2 4.6h9.6" />
      <path d="M6.8 9h7" />
      <path d="M6.8 13.4h4.8" />
      <circle cx="4.4" cy="9" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.4" cy="13.4" r="0.9" fill="currentColor" stroke="none" />
    </Ink>
  );
}

export function IconBacklinks(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9.8 6.4h3.6l2.4 2.4v5.1a.9.9 0 0 1-.9.9h-5.1a.9.9 0 0 1-.9-.9V7.3a.9.9 0 0 1 .9-.9Z" />
      <path d="M13.4 6.4v2.4h2.4" />
      <circle cx="3.6" cy="6" r="1.4" />
      <circle cx="3.6" cy="12.2" r="1.4" />
      <path d="M5 6h2.6M5 12.2h2.6" />
    </Ink>
  );
}

export function IconTags(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M3.4 8.5V4.4a1 1 0 0 1 1-1h4.1l7.1 7.1a1.2 1.2 0 0 1 0 1.7l-3.4 3.4a1.2 1.2 0 0 1-1.7 0L3.4 8.5Z" />
      <circle cx="6.6" cy="6.6" r="1.1" />
    </Ink>
  );
}

export function IconSearch(p: IconProps) {
  return (
    <Ink {...p}>
      <circle cx="8" cy="8" r="4.3" />
      <path d="m11.2 11.2 3.4 3.4" />
    </Ink>
  );
}

export function IconHistory(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 2.9a6.1 6.1 0 1 1-6 7.2" />
      <path d="M3 3.6v3.1h3.1" />
      <path d="M9 5.6V9l2.5 1.5" />
    </Ink>
  );
}

export function IconCalendar(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.4 5.2h9.2a1 1 0 0 1 1 1v7.4a1 1 0 0 1-1 1H4.4a1 1 0 0 1-1-1V6.2a1 1 0 0 1 1-1Z" />
      <path d="M3.4 8.2h11.2M6.2 3v3.1M11.8 3v3.1" />
      <circle cx="6.4" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="9" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="11.6" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
    </Ink>
  );
}

/* ——— 图谱 / AI / 插件 / 设置 / 关于 / 更多 / 主题 ——— */

export function IconGraph(p: IconProps) {
  return (
    <Ink {...p}>
      <circle cx="9" cy="4.1" r="1.5" />
      <circle cx="4.2" cy="13.1" r="1.5" />
      <circle cx="13.8" cy="13.1" r="1.5" />
      <path d="M8.1 5.3 5 11.8M9.9 5.3 13 11.8M5.7 13.1h6.6" />
    </Ink>
  );
}

export function IconAiStar(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 2.4 10.6 6.8 15 8.4 10.6 10 9 14.4 7.4 10 3 8.4 7.4 6.8Z" />
    </Ink>
  );
}

export function IconPlugins(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 2.6 13.6 5.3v5.4L9 13.4 4.4 10.7V5.3L9 2.6Z" />
      <circle cx="9" cy="8" r="1.4" />
    </Ink>
  );
}

export function IconSettings(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M3.4 5.4h2.2M8.8 5.4h5.8" />
      <circle cx="7" cy="5.4" r="1.6" />
      <path d="M3.4 9h6.3M13.3 9h1.3" />
      <circle cx="11.5" cy="9" r="1.6" />
      <path d="M3.4 12.6h1M7.2 12.6h7.4" />
      <circle cx="5.5" cy="12.6" r="1.4" />
    </Ink>
  );
}

export function IconAbout(p: IconProps) {
  return (
    <Ink {...p}>
      <circle cx="9" cy="9" r="6.2" />
      <path d="M9 8.1v4.4" />
      <circle cx="9" cy="5.9" r="0.85" fill="currentColor" stroke="none" />
    </Ink>
  );
}

export function IconMore(p: IconProps) {
  return (
    <Ink {...p}>
      <circle cx="4.3" cy="9" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="13.7" cy="9" r="1.2" fill="currentColor" stroke="none" />
    </Ink>
  );
}

export function IconSun(p: IconProps) {
  return (
    <Ink {...p}>
      <circle cx="9" cy="9" r="3.1" />
      <path d="M9 2.4v1.5M9 14.1v1.5M2.4 9h1.5M14.1 9h1.5M4.4 4.4l1.1 1.1M12.5 12.5l1.1 1.1M13.6 4.4l-1.1 1.1M5.5 12.5l-1.1 1.1" />
    </Ink>
  );
}

export function IconMoon(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M11.2 3.1a6.3 6.3 0 1 0 3.7 8 5.1 5.1 0 0 1-3.7-8Z" />
    </Ink>
  );
}

/* ——— 通用动作 ——— */

export function IconPlus(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 3.4v11.2M3.4 9h11.2" />
    </Ink>
  );
}

export function IconClose(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.3 4.3 13.7 13.7M13.7 4.3 4.3 13.7" />
    </Ink>
  );
}

export function IconCheck(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="m4.2 9.4 3.2 3.1 6.4-7" />
    </Ink>
  );
}

export function IconChevronLeft(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M10.8 3.9 6.2 9l4.6 5.1" />
    </Ink>
  );
}

export function IconChevronRight(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M7.2 3.9 11.8 9l-4.6 5.1" />
    </Ink>
  );
}

export function IconChevronDown(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="m3.9 6.9 5.1 4.6 5.1-4.6" />
    </Ink>
  );
}

export function IconChevronUp(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="m3.9 11.1 5.1-4.6 5.1 4.6" />
    </Ink>
  );
}

/* ——— 工具栏 ——— */

export function IconAuxDock(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.5 3.6h8.2l1.5 1.5v9.3H4.5a1 1 0 0 1-1-1V4.6a1 1 0 0 1 1-1Z" />
      <path d="M12 3.6v10.8" />
      <path d="M9.3 6.4v2.2" />
    </Ink>
  );
}

export function IconImmersive(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M6.4 2.8H2.8v3.6M11.6 2.8h3.6v3.6M15.2 11.6v3.6h-3.6M6.4 15.2H2.8v-3.6" />
    </Ink>
  );
}

export function IconExitImmersive(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M2.8 6.4h3.6V2.8M15.2 6.4h-3.6V2.8M15.2 11.6h-3.6v3.6M2.8 11.6h3.6v3.6" />
    </Ink>
  );
}

export function IconSave(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 2.9v7.3M6.3 7.6 9 10.3l2.7-2.7" />
      <path d="M3.6 12.2v1.5a1 1 0 0 0 1 1h8.8a1 1 0 0 0 1-1v-1.5" />
    </Ink>
  );
}

export function IconMinimize(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M3.6 9h10.8" />
    </Ink>
  );
}

export function IconMaximize(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.2 4.2h9.6v9.6H4.2Z" />
    </Ink>
  );
}

export function IconRestore(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M6.6 5h6.1a1 1 0 0 1 1 1v6.1" />
      <path d="M4.4 7.3h6.2a1 1 0 0 1 1 1v4.9a1 1 0 0 1-1 1H4.4a1 1 0 0 1-1-1V8.3a1 1 0 0 1 1-1Z" />
    </Ink>
  );
}

/* ——— 文件 / 文件夹 ——— */

export function IconFile(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M5.2 2.8h5.5l3.5 3.6v8.2a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1V3.8a1 1 0 0 1 1-1Z" />
      <path d="M10.4 2.8v3.7h3.8" />
      <path d="M6.8 9.6h4.6M6.8 12.2h3.1" />
    </Ink>
  );
}

export function IconFolder(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M3.3 12.4V5.5a1 1 0 0 1 1-1h2.5l1.5 1.7h4.9a1 1 0 0 1 1 1v5.2a1 1 0 0 1-1 1H4.3a1 1 0 0 1-1-1Z" />
    </Ink>
  );
}

/* ——— AI 助手面板 ——— */

export function IconSummarize(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.2 5.2h9.6" />
      <path d="M7 9h6.8" />
      <path d="M7 12.8h5.2" />
      <circle cx="4.6" cy="9" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="4.6" cy="12.8" r="0.9" fill="currentColor" stroke="none" />
    </Ink>
  );
}

export function IconPolish(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="m10.6 3.2 4.2 4.2-6.3 6.3-4 .8.8-4 5.3-7.3Z" />
      <path d="m9.6 4.2 3.1 3.1" />
      <path d="M13.9 11.4 14.4 12.9 15.9 13.4 14.4 13.9 13.9 15.4 13.4 13.9 11.9 13.4 13.4 12.9Z" />
    </Ink>
  );
}

export function IconContinue(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.3 13.7 5.1 10.4 11.4 4.1a1.4 1.4 0 0 1 2 0l1.5 1.5a1.4 1.4 0 0 1 0 2L8.6 13l-3.3.8Z" />
      <path d="m10.3 5.2 2.5 2.5" />
    </Ink>
  );
}

export function IconProofread(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 2.7 14 4.6v3.9c0 3.2-2.6 5.5-5 6.5-2.4-1-5-3.3-5-6.5V4.6L9 2.7Z" />
      <path d="m6.7 9 1.6 1.6 3-3.4" />
    </Ink>
  );
}

export function IconTranslate(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M2.6 12.9 5 5.7l2.4 7.2M3.5 10.3h3" />
      <path d="M11.4 5.2v1.3M10.1 7.4h4.6" />
      <path d="M10.6 10.3l3.5 3.2M14.3 9.9l-3.6 3.6" />
    </Ink>
  );
}

export function IconExtractLinks(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M7.6 10.4 10.4 7.6" />
      <path d="M6.5 11.5 5.3 12.7a2.4 2.4 0 0 1-3.4-3.4l1.8-1.8a2.4 2.4 0 0 1 3.4 0" />
      <path d="m11.5 6.5 1.2-1.2a2.4 2.4 0 0 1 3.4 3.4l-1.8 1.8a2.4 2.4 0 0 1-3.4 0" />
    </Ink>
  );
}

export function IconCopy(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M6.4 5.6V4.2a1 1 0 0 1 1-1h6.2a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1h-1.4" />
      <path d="M4.4 6.4h6.2a1 1 0 0 1 1 1v6.2a1 1 0 0 1-1 1H4.4a1 1 0 0 1-1-1V7.4a1 1 0 0 1 1-1Z" />
    </Ink>
  );
}

export function IconInsert(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M9 10.8V3.2M6.4 5.8 9 3.2l2.6 2.6" />
      <path d="M3.8 12.4h10.4" />
    </Ink>
  );
}

export function IconReplace(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.2 8.6a4.8 4.8 0 0 1 8.2-3.4" />
      <path d="M13.8 9.4a4.8 4.8 0 0 1-8.2 3.4" />
      <path d="M12.4 2.9v2.5h-2.5M5.6 15.1v-2.5h2.5" />
    </Ink>
  );
}

export function IconNewNote(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M5.2 2.8h5.5l3.5 3.6v8.2a1 1 0 0 1-1 1H5.2a1 1 0 0 1-1-1V3.8a1 1 0 0 1 1-1Z" />
      <path d="M10.4 2.8v3.7h3.8" />
      <path d="M9 8.6v4.4M6.8 10.8h4.4" />
    </Ink>
  );
}

export function IconTrash(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M4.2 6h9.6" />
      <path d="M7.4 3.4h3.2" />
      <path d="m5.4 6 .6 8a1 1 0 0 0 1 .9h4a1 1 0 0 0 1-.9l.6-8" />
      <path d="M7.9 8.9v3.5M10.1 8.9v3.5" />
    </Ink>
  );
}

export function IconBookmark(p: IconProps) {
  return (
    <Ink {...p}>
      <path d="M5 2.9h8v12.2l-4-2.7-4 2.7V2.9Z" />
    </Ink>
  );
}
