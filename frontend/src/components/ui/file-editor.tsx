"use client";

import { useCallback, useEffect, useState } from "react";
import {
  downloadFile,
  getFileContent,
  saveFileContent,
} from "@/utils/api";
import { TEXT } from "@/config/texts";

interface FileEditorProps {
  entry: { name: string; path: string };
  onClose: () => void;
}

export default function FileEditor({ entry, onClose }: FileEditorProps) {
  const [content, setContent] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const text = await getFileContent(entry.path);
      setContent(text);
      setOriginalContent(text);
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.editor.readError);
    } finally {
      setLoading(false);
    }
  }, [entry.path]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveFileContent(entry.path, content, true);
      setOriginalContent(content);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : TEXT.editor.saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = async () => {
    setContent(originalContent);
    setError(null);
  };

  const isDirty = content !== originalContent;

  if (error) {
    return (
      <div className="flex flex-col h-full border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 shadow-sm flex-1">
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-between">
          <span className="font-mono text-sm text-zinc-800 dark:text-zinc-200 truncate" title={entry.path}>
            {entry.name}
          </span>
          <button
            onClick={onClose}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            {TEXT.common.close}
          </button>
        </div>
        <div className="flex-1 p-6 text-center text-red-500 dark:text-red-400">
          <p className="font-medium">{error}</p>
          <button
            onClick={load}
            className="mt-3 text-xs underline underline-offset-4 hover:text-red-700 dark:hover:text-red-300"
          >
            {TEXT.common.retry}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 overflow-hidden shadow-sm flex-1">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-zinc-400 select-none">📄</span>
          <span
            className="font-mono text-sm text-zinc-800 dark:text-zinc-200 truncate"
            title={entry.path}
          >
            {entry.name}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {saved && (
            <span className="text-xs text-green-600 dark:text-green-400">
              {TEXT.common.saved}
            </span>
          )}
          {!isDirty && !saved && (
            <span className="text-xs text-zinc-500 dark:text-zinc-500">
              {TEXT.common.noChanges}
            </span>
          )}
          <button
            onClick={handleDiscard}
            disabled={!isDirty || saving}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white disabled:opacity-50"
          >
            {TEXT.common.discard}
          </button>
          <button
            disabled={!isDirty || saving}
            onClick={handleSave}
            className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-zinc-300 disabled:cursor-not-allowed text-white rounded transition-colors"
          >
            {saving ? TEXT.common.saving : TEXT.common.save}
          </button>
          <button
            onClick={() => downloadFile(entry.path, entry.name)}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 ml-2"
          >
            ⬇ {TEXT.common.download}
          </button>
          <button
            onClick={onClose}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            {TEXT.common.close}
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-hidden">
        {loading ? (
          <div className="flex h-full items-center justify-center text-zinc-500">
            Cargando…
          </div>
        ) : (
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="flex-1 w-full h-full p-4 font-mono text-sm text-zinc-900 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-950 outline-none resize-none"
            spellCheck={false}
          />
        )}
      </div>
    </div>
  );
}
