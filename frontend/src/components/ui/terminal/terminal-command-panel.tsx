"use client";

import { TEXT } from "@/config/texts";
import { QUICK_COMMAND_GROUPS } from "@/utils/commands";
import { SavedCommand } from "@/utils/saved-commands";
import { ServiceRecord } from "@/utils/terminal";
import { savedCommandText } from "@/utils/terminal-format";
import { Button, ListItem } from "@/components/ui/buttons";
import { EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/inputs";
import { MenuPanel } from "@/components/ui/overlays";
import SectionLabel from "@/components/ui/section-label";

interface TerminalCommandPanelProps {
  open: boolean;
  onClose: () => void;
  panelTab: "quick" | "saved";
  onTabChange: (tab: "quick" | "saved") => void;
  savedSearch: string;
  onSavedSearchChange: (value: string) => void;
  savedCommands: SavedCommand[];
  filteredSaved: SavedCommand[];
  deleteId: string | null;
  activeService: ServiceRecord | null;
  onSaveCurrent: () => void;
  onPickCommand: (command: string) => void;
  onRunSaved: (item: SavedCommand) => void;
  onUseSaved: (item: SavedCommand) => void;
  onEditSaved: (item: SavedCommand) => void;
  onRequestDelete: (id: string) => void;
  onCancelDelete: () => void;
  onDeleteSaved: (id: string) => void;
}

export default function TerminalCommandPanel({
  open,
  onClose,
  panelTab,
  onTabChange,
  savedSearch,
  onSavedSearchChange,
  savedCommands,
  filteredSaved,
  deleteId,
  activeService,
  onSaveCurrent,
  onPickCommand,
  onRunSaved,
  onUseSaved,
  onEditSaved,
  onRequestDelete,
  onCancelDelete,
  onDeleteSaved,
}: TerminalCommandPanelProps) {
  if (!open) return null;

  return (
    <>
      <div className="absolute inset-0 z-20" onClick={onClose} />
      <MenuPanel
        tone="terminal"
        className="absolute inset-x-2 top-11 z-30 max-h-[72%] overflow-y-auto"
      >
        <div className="sticky top-0 z-10 bg-terminal-panel border-b border-terminal-border">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <div className="flex items-center gap-1">
              <ListItem
                tone="terminal"
                size="none"
                fullWidth={false}
                active={panelTab === "quick"}
                className="rounded-md px-2 py-1 text-[11px]"
                onClick={() => onTabChange("quick")}
              >
                ⚡ Rápidos
              </ListItem>
              <ListItem
                tone="terminal"
                size="none"
                fullWidth={false}
                active={panelTab === "saved"}
                className="rounded-md px-2 py-1 text-[11px]"
                onClick={() => {
                  onTabChange("saved");
                  onCancelDelete();
                }}
              >
                ★ Guardados ({savedCommands.length})
              </ListItem>
            </div>
            <Button
              theme="terminal"
              variant="ghost"
              size="none"
              className="text-[11px]"
              onClick={onClose}
            >
              {TEXT.terminal.close}
            </Button>
          </div>
          {panelTab === "saved" && (
            <div className="flex items-center gap-2 px-3 pb-2">
              <Input
                theme="terminal"
                size="sm"
                className="min-w-0 flex-1"
                value={savedSearch}
                onChange={(event) => onSavedSearchChange(event.target.value)}
                placeholder={TEXT.files.searchSaved}
              />
              <Button
                onClick={onSaveCurrent}
                theme="terminal"
                variant="primary"
                size="xs"
                className="shrink-0"
              >
                ＋ Guardar
              </Button>
            </div>
          )}
        </div>

        {panelTab === "quick" ? (
          QUICK_COMMAND_GROUPS.map((group) => (
            <div key={group.title} className="px-2 py-2">
              <SectionLabel tone="terminal" className="px-1 pb-1">
                {group.title}
              </SectionLabel>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {group.commands.map((item) => (
                  <ListItem
                    key={item.command}
                    tone="terminal"
                    size="xs"
                    leading={
                      <span className="text-sm leading-none">{item.icon}</span>
                    }
                    onClick={() => onPickCommand(item.command)}
                  >
                    <span className="block text-xs text-terminal-text truncate">
                      {item.label}
                    </span>
                    <span className="block text-[10px] font-mono text-terminal-muted truncate">
                      {item.command}
                    </span>
                  </ListItem>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="px-2 py-2">
            {savedCommands.length === 0 ? (
              <EmptyState tone="terminal" size="sm">
                {TEXT.terminal.noSavedCommands}
                <div className="mt-3">
                  <Button
                    theme="terminal"
                    variant="primary"
                    size="xs-wide"
                    pill
                    onClick={onSaveCurrent}
                  >
                    {TEXT.terminal.saveCurrent}
                  </Button>
                </div>
              </EmptyState>
            ) : filteredSaved.length === 0 ? (
              <EmptyState tone="terminal" size="sm">
                {TEXT.terminal.noSavedResults(savedSearch)}
              </EmptyState>
            ) : (
              <div className="space-y-1">
                {filteredSaved.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-terminal-border bg-terminal-panel/60 px-2.5 py-2"
                  >
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-terminal-text truncate">
                          {item.name}
                        </p>
                        <p className="text-[10px] font-mono text-terminal-muted truncate">
                          {savedCommandText(item)}
                        </p>
                        {item.description && (
                          <p className="mt-0.5 text-[10px] text-terminal-muted truncate">
                            {item.description}
                          </p>
                        )}
                      </div>
                      {deleteId === item.id ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            theme="terminal"
                            variant="dangerGhost"
                            size="icon-sm"
                            title={TEXT.terminal.yes}
                            aria-label={TEXT.terminal.yes}
                            onClick={() => onDeleteSaved(item.id)}
                          >
                            {TEXT.terminal.yes}
                          </Button>
                          <Button
                            theme="terminal"
                            variant="ghost"
                            size="icon-sm"
                            title={TEXT.terminal.no}
                            aria-label={TEXT.terminal.no}
                            onClick={onCancelDelete}
                          >
                            {TEXT.terminal.no}
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <Button
                            theme="terminal"
                            variant="ghost"
                            size="icon-sm"
                            title={TEXT.terminal.run}
                            aria-label={TEXT.terminal.run}
                            onClick={() => onRunSaved(item)}
                            disabled={!!activeService}
                          >
                            ▶
                          </Button>
                          <Button
                            theme="terminal"
                            variant="ghost"
                            size="icon-sm"
                            title={TEXT.terminal.useInInput}
                            aria-label={TEXT.terminal.useInInput}
                            onClick={() => onUseSaved(item)}
                          >
                            ↳
                          </Button>
                          <Button
                            theme="terminal"
                            variant="ghost"
                            size="icon-sm"
                            title={TEXT.common.edit}
                            aria-label={TEXT.common.edit}
                            onClick={() => onEditSaved(item)}
                          >
                            ✏️
                          </Button>
                          <Button
                            theme="terminal"
                            variant="ghost"
                            size="icon-sm"
                            title={TEXT.common.delete}
                            aria-label={TEXT.common.delete}
                            onClick={() => onRequestDelete(item.id)}
                          >
                            🗑️
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </MenuPanel>
    </>
  );
}
