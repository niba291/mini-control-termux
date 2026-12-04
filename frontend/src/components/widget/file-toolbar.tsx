"use client";

import { useEffect, useRef, useState } from "react";
import { FileTypeFilter } from "@/utils/media";
import { TEXT } from "@/config/texts";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import ListItem from "@/components/ui/list-item";
import MenuPanel from "@/components/ui/menu-panel";
import SectionLabel from "@/components/ui/section-label";
import ViewOptions, {
  ViewOptionsContent,
} from "@/components/widget/view-options";

type ViewMode = "list" | "grid";
type OpenMenu = "new" | "mobile" | null;

interface FileToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  showHidden: boolean;
  onShowHiddenChange: (value: boolean) => void;
  typeFilter: FileTypeFilter;
  onTypeFilterChange: (value: FileTypeFilter) => void;
  onNewFolder: () => void;
  onUploadFile: () => void;
  onUploadFolder: () => void;
}

export default function FileToolbar({
  search,
  onSearchChange,
  viewMode,
  onViewModeChange,
  showHidden,
  onShowHiddenChange,
  typeFilter,
  onTypeFilterChange,
  onNewFolder,
  onUploadFile,
  onUploadFolder,
}: FileToolbarProps) {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const actions = [
    { label: TEXT.button.newFolder, icon: "📁", run: onNewFolder },
    { label: TEXT.button.uploadFile, icon: "📤", run: onUploadFile },
    { label: TEXT.button.uploadFolder, icon: "📂", run: onUploadFolder },
  ];

  const runAction = (run: () => void) => {
    setOpenMenu(null);
    run();
  };

  const filtersActive = showHidden || typeFilter !== "all";

  return (
    <div
      ref={toolbarRef}
      className="flex items-center gap-2 border-b border-border px-3 py-2 md:gap-4 md:px-6 md:py-3"
    >
      <div className="relative min-w-0 flex-1 md:max-w-2xl">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-subtle text-sm">
          🔍
        </span>
        <Input
          variant="search"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          onFocus={() => setOpenMenu(null)}
          placeholder={TEXT.placeholder.search}
        />
      </div>

      <div className="hidden items-center gap-2 md:ml-auto md:flex">
        <div
          className="flex items-center rounded-md border border-border-control p-0.5"
          role="group"
          aria-label={TEXT.viewOptions.layout}
        >
          <button
            type="button"
            className={`flex h-8 w-8 items-center justify-center rounded text-base transition-colors ${
              viewMode === "list"
                ? "bg-surface-active text-foreground"
                : "text-muted hover:bg-surface-hover"
            }`}
            onClick={() => onViewModeChange("list")}
            aria-label={TEXT.viewOptions.listView}
            title={TEXT.viewOptions.listView}
            aria-pressed={viewMode === "list"}
          >
            ☷
          </button>
          <button
            type="button"
            className={`flex h-8 w-8 items-center justify-center rounded text-base transition-colors ${
              viewMode === "grid"
                ? "bg-surface-active text-foreground"
                : "text-muted hover:bg-surface-hover"
            }`}
            onClick={() => onViewModeChange("grid")}
            aria-label={TEXT.viewOptions.gridView}
            title={TEXT.viewOptions.gridView}
            aria-pressed={viewMode === "grid"}
          >
            ▦
          </button>
        </div>

        <ViewOptions
          showHidden={showHidden}
          onShowHiddenChange={onShowHiddenChange}
          typeFilter={typeFilter}
          onTypeFilterChange={onTypeFilterChange}
        />

        <div className="relative">
          <Button
            variant="secondary"
            size="none"
            pill
            aria-label={TEXT.button.new}
            aria-expanded={openMenu === "new"}
            aria-haspopup="true"
            className="h-10 w-10 px-0 text-sm shadow-sm hover:shadow md:h-auto md:w-auto md:pl-4 md:pr-5 md:py-2.5"
            onClick={() =>
              setOpenMenu(openMenu === "new" ? null : "new")
            }
          >
            <span className="text-primary text-lg leading-none">+</span>
            <span className="hidden md:inline">{TEXT.button.new}</span>
          </Button>

          {openMenu === "new" && (
            <MenuPanel
              elevation="lg"
              className="absolute right-0 mt-2 w-52 py-2 z-20"
            >
              {actions.map((action) => (
                <ListItem
                  key={action.label}
                  size="lg"
                  leading={
                    <span className="leading-none">{action.icon}</span>
                  }
                  onClick={() => runAction(action.run)}
                >
                  {action.label}
                </ListItem>
              ))}
            </MenuPanel>
          )}
        </div>
      </div>

      <div className="relative md:hidden">
        <Button
          variant={filtersActive ? "secondaryActive" : "secondary"}
          size="none"
          pill
          aria-label={TEXT.button.options}
          aria-expanded={openMenu === "mobile"}
          aria-haspopup="true"
          className="h-10 w-10 px-0 text-base shadow-sm"
          onClick={() =>
            setOpenMenu(openMenu === "mobile" ? null : "mobile")
          }
        >
          ☰
        </Button>

        {openMenu === "mobile" && (
          <div className="fixed inset-0 z-50">
            <div
              className="absolute inset-0 bg-overlay/60 backdrop-blur-sm"
              onClick={() => setOpenMenu(null)}
            />

            <div
              role="dialog"
              aria-modal="true"
              aria-label={TEXT.button.options}
              className="absolute inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col border-l border-border bg-surface shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                <p className="text-sm font-semibold text-foreground">
                  {TEXT.button.options}
                </p>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={TEXT.common.close}
                  onClick={() => setOpenMenu(null)}
                >
                  ✕
                </Button>
              </div>

              <div className="flex-1 overflow-y-auto py-2">
                <SectionLabel className="px-4 pt-1 pb-1.5">
                  {TEXT.viewOptions.title}
                </SectionLabel>
                <div className="px-2 pb-1">
                  <ListItem
                    size="sm"
                    active={viewMode === "list"}
                    leading={<span className="text-base leading-none">☷</span>}
                    trailing={
                      viewMode === "list" ? (
                        <span className="text-xs">✓</span>
                      ) : undefined
                    }
                    onClick={() => onViewModeChange("list")}
                  >
                    {TEXT.viewOptions.listView}
                  </ListItem>
                  <ListItem
                    size="sm"
                    active={viewMode === "grid"}
                    leading={<span className="text-base leading-none">▦</span>}
                    trailing={
                      viewMode === "grid" ? (
                        <span className="text-xs">✓</span>
                      ) : undefined
                    }
                    onClick={() => onViewModeChange("grid")}
                  >
                    {TEXT.viewOptions.gridView}
                  </ListItem>
                </div>

                <div className="my-1 border-t border-border-subtle" />

                <ViewOptionsContent
                  showHidden={showHidden}
                  onShowHiddenChange={onShowHiddenChange}
                  typeFilter={typeFilter}
                  onTypeFilterChange={onTypeFilterChange}
                />

                <div className="my-1 border-t border-border-subtle" />

                <SectionLabel className="px-4 pt-1.5 pb-1">
                  {TEXT.button.new}
                </SectionLabel>
                <div className="px-2 pb-1">
                  {actions.map((action) => (
                    <ListItem
                      key={action.label}
                      size="sm"
                      leading={
                        <span className="text-base leading-none">
                          {action.icon}
                        </span>
                      }
                      onClick={() => runAction(action.run)}
                    >
                      {action.label}
                    </ListItem>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
