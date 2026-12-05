"use client";

import { RefObject } from "react";
import { TEXT } from "@/config/texts";
import { Suggestion } from "@/utils/terminal-types";
import { PROMPT } from "@/utils/terminal-format";
import { ListItem } from "@/components/ui/buttons";
import { MenuPanel } from "@/components/ui/overlays";

interface TerminalInputProps {
  input: string;
  inputRef: RefObject<HTMLInputElement | null>;
  disabled: boolean;
  placeholder: string;
  onChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  suggestions: Suggestion[];
  suggestionsVisible: boolean;
  suggestIndex: number;
  onSuggestIndexChange: (index: number) => void;
  onAcceptSuggestion: (suggestion: Suggestion) => void;
}

export default function TerminalInput({
  input,
  inputRef,
  disabled,
  placeholder,
  onChange,
  onKeyDown,
  onBlur,
  suggestions,
  suggestionsVisible,
  suggestIndex,
  onSuggestIndexChange,
  onAcceptSuggestion,
}: TerminalInputProps) {
  return (
    <div className="relative p-3 border-t border-terminal-border bg-terminal-panel flex items-center gap-2">
      {suggestionsVisible && (
        <MenuPanel
          tone="terminal"
          className="absolute bottom-full left-2 right-2 mb-1 z-40 overflow-hidden"
        >
          <div className="max-h-56 overflow-y-auto py-1">
            {suggestions.map((suggestion, index) => (
              <ListItem
                key={suggestion.id}
                tone="terminal"
                size="none"
                active={index === suggestIndex}
                className="gap-2 px-3 py-1.5"
                leading={
                  <span className="text-sm leading-none">{suggestion.icon}</span>
                }
                trailing={
                  <span className="text-[10px] text-terminal-muted truncate max-w-[45%]">
                    {suggestion.hint}
                  </span>
                }
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onAcceptSuggestion(suggestion)}
                onMouseEnter={() => onSuggestIndexChange(index)}
              >
                <span className="text-xs font-mono text-terminal-text truncate">
                  {suggestion.label}
                </span>
              </ListItem>
            ))}
          </div>
          <div className="px-3 py-1 border-t border-terminal-border text-[10px] text-terminal-muted">
            Tab completar · ↑↓ navegar · Esc cerrar
          </div>
        </MenuPanel>
      )}

      <span className="text-terminal-green text-sm font-mono select-none shrink-0">
        {PROMPT}
      </span>
      <input
        ref={inputRef}
        value={input}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        className="flex-1 min-w-0 bg-transparent text-terminal-text outline-none placeholder-terminal-muted text-sm disabled:opacity-60"
        aria-label={TEXT.terminal.commandLabel}
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  );
}
