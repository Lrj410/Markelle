import { useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import type { ActivityId, PanelId } from "../lib/dock";
import { isPanelVisible, type DockLayout } from "../lib/dock";
import { moreMenuPanelIds } from "../lib/panelRegistry";
import type { ColorScheme } from "../lib/types";
import { t } from "../lib/i18n";
import { useLocale } from "../hooks/useLocale";
import { formatChord } from "../lib/modKey";
import {
  IconAbout,
  IconAiStar,
  IconBacklinks,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconGraph,
  IconHistory,
  IconMoon,
  IconMore,
  IconPlugins,
  IconSearch,
  IconSettings,
  IconSun,
  IconTags,
  IconToc,
  IconVault,
} from "./ui/icons";

interface Props {
  dock: DockLayout;
  graphOpen: boolean;
  vaultOpen: boolean;
  pluginsOpen: boolean;
  scheme: ColorScheme;
  dark: boolean;
  expanded?: boolean;
  onToggleExpanded?: () => void;
  onTogglePanel: (id: PanelId) => void;
  onGraph: () => void;
  onPlugins: () => void;
  onAbout: () => void;
  onSettings: () => void;
  settingsOpen?: boolean;
  onToggleTheme: () => void;
}

/** 18×18 墨线图标（见 ui/icons.tsx）—— 统一 1.5 线宽与折角母题 */
const ICONS: Record<ActivityId | "theme-sun" | "theme-moon" | "about" | "more", ReactNode> = {
  vault: <IconVault />,
  toc: <IconToc />,
  backlinks: <IconBacklinks />,
  tags: <IconTags />,
  query: <IconSearch />,
  history: <IconHistory />,
  calendar: <IconCalendar />,
  ai: <IconAiStar />,
  plugins: <IconPlugins />,
  graph: <IconGraph />,
  settings: <IconSettings />,
  about: <IconAbout />,
  more: <IconMore />,
  "theme-sun": <IconSun />,
  "theme-moon": <IconMoon />,
};

const PANEL_LABEL: Record<PanelId, () => string> = {
  vault: () => t("panel.vault"),
  toc: () => t("panel.toc"),
  backlinks: () => t("panel.backlinks"),
  tags: () => t("panel.tags"),
  query: () => t("panel.query"),
  history: () => t("panel.history"),
  calendar: () => t("panel.calendar"),
  ai: () => t("panel.ai"),
};

export function ActivityBar({
  dock,
  graphOpen,
  vaultOpen,
  pluginsOpen,
  scheme,
  dark,
  expanded = true,
  onToggleExpanded,
  onTogglePanel,
  onGraph,
  onPlugins,
  onAbout,
  onSettings,
  settingsOpen = false,
  onToggleTheme,
}: Props) {
  useLocale();
  const themeLabel = t("panel.theme");
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  const moreIds = moreMenuPanelIds();
  const secondaryActive = moreIds.some((id) => isPanelVisible(dock, id));

  const item = (
    id: PanelId,
    label: string,
    disabled?: boolean,
    titleExtra?: string,
  ) => (
    <button
      key={id}
      type="button"
      className={clsx("activity-btn", { active: isPanelVisible(dock, id) })}
      aria-label={label}
      aria-pressed={isPanelVisible(dock, id)}
      title={titleExtra ?? label}
      disabled={disabled}
      onClick={() => onTogglePanel(id)}
    >
      <span className="activity-btn-icon" aria-hidden="true">
        {ICONS[id]}
      </span>
      {expanded ? <span className="activity-btn-label">{label}</span> : null}
    </button>
  );

  const action = (
    key: string,
    label: string,
    icon: ReactNode,
    opts: {
      active?: boolean;
      disabled?: boolean;
      title?: string;
      onClick: () => void;
    },
  ) => (
    <button
      key={key}
      type="button"
      className={clsx("activity-btn", { active: opts.active })}
      aria-label={label}
      aria-pressed={opts.active !== undefined ? opts.active : undefined}
      title={opts.title ?? label}
      disabled={opts.disabled}
      onClick={opts.onClick}
    >
      <span className="activity-btn-icon" aria-hidden="true">
        {icon}
      </span>
      {expanded ? <span className="activity-btn-label">{label}</span> : null}
    </button>
  );

  return (
    <nav
      className={clsx("activity-bar", { expanded })}
      aria-label={t("panel.activity")}
    >
      <div className="activity-group">
        {item(
          "vault",
          PANEL_LABEL.vault(),
          false,
          `${PANEL_LABEL.vault()} ${formatChord("Shift", "B")}`,
        )}
        {item("toc", PANEL_LABEL.toc())}
        {item("ai", PANEL_LABEL.ai(), false, `${PANEL_LABEL.ai()} Alt+A`)}
        {action("graph", t("panel.graph"), ICONS.graph, {
          active: graphOpen,
          disabled: !vaultOpen,
          title: vaultOpen ? `${t("panel.graph")} ${formatChord("G")}` : t("vault.needOpen"),
          onClick: onGraph,
        })}
        <div className="activity-more" ref={moreRef}>
          <button
            type="button"
            className={clsx("activity-btn", { active: moreOpen || secondaryActive })}
            aria-label={t("panel.morePanels")}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            title={t("panel.morePanels")}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <span className="activity-btn-icon" aria-hidden="true">
              {ICONS.more}
            </span>
            {expanded ? <span className="activity-btn-label">{t("panel.morePanels")}</span> : null}
          </button>
          {moreOpen ? (
            <div className="activity-more-menu" role="menu" aria-label={t("panel.morePanels")}>
              {moreIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="menuitem"
                  className={clsx("activity-more-item", {
                    active: isPanelVisible(dock, id),
                  })}
                  onClick={() => {
                    onTogglePanel(id);
                    setMoreOpen(false);
                  }}
                >
                  <span className="activity-btn-icon" aria-hidden>
                    {ICONS[id]}
                  </span>
                  <span>{PANEL_LABEL[id]()}</span>
                </button>
              ))}
              <button
                type="button"
                role="menuitem"
                className={clsx("activity-more-item", { active: pluginsOpen })}
                onClick={() => {
                  setMoreOpen(false);
                  onPlugins();
                }}
              >
                <span className="activity-btn-icon" aria-hidden>
                  {ICONS.plugins}
                </span>
                <span>{t("panel.plugins")}</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <div className="activity-group activity-group-bottom">
        {onToggleExpanded ? (
          <button
            type="button"
            className="activity-btn activity-expand-toggle"
            aria-label={expanded ? t("panel.collapseRail") : t("panel.expandRail")}
            title={expanded ? t("panel.collapseRail") : t("panel.expandRail")}
            aria-expanded={expanded}
            onClick={onToggleExpanded}
          >
            <span className="activity-btn-icon" aria-hidden>
              {expanded ? (
                <IconChevronLeft />
              ) : (
                <IconChevronRight />
              )}
            </span>
            {expanded ? (
              <span className="activity-btn-label">{t("panel.collapseRail")}</span>
            ) : null}
          </button>
        ) : null}
        {action("settings", t("panel.settings"), ICONS.settings, {
          active: settingsOpen,
          title: `${t("panel.settings")} ${formatChord(",")}`,
          onClick: onSettings,
        })}
        {action(
          "theme",
          themeLabel,
          dark ? ICONS["theme-sun"] : ICONS["theme-moon"],
          {
            title: scheme === "system" ? `${themeLabel}${t("panel.themeSystem")}` : themeLabel,
            onClick: onToggleTheme,
          },
        )}
        {action("about", t("panel.about"), ICONS.about, {
          title: `${t("panel.about")} ${t("common.brand")}`,
          onClick: onAbout,
        })}
      </div>
    </nav>
  );
}
