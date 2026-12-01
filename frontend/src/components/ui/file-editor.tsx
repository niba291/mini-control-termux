"use client";

import { useCallback, useEffect, useState } from "react";
import {
  downloadFile,
  getFileContent,
  saveFileContent,
} from "@/utils/api";
import { TEXT } from "@/config/texts";
import Button from "@/components/ui/button";
import ErrorState from "@/components/ui/error-state";
import Textarea from "@/components/ui/textarea";
import ViewerPanel from "@/components/ui/viewer-panel";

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
      <ViewerPanel
        title={entry.name}
        path={entry.path}
        actions={
          <Button variant="ghost" size="xs" onClick={onClose}>
            {TEXT.common.close}
          </Button>
        }
        bodyClassName="overflow-y-auto"
      >
        <ErrorState message={error} onRetry={load} />
      </ViewerPanel>
    );
  }

  return (
    <ViewerPanel
      title={entry.name}
      path={entry.path}
      icon="📄"
      bodyClassName="overflow-hidden"
      actions={
        <div className="flex items-center gap-2">
          {saved && (
            <span className="text-xs text-success">
              {TEXT.common.saved}
            </span>
          )}
          {!isDirty && !saved && (
            <span className="text-xs text-muted">
              {TEXT.common.noChanges}
            </span>
          )}
          <Button
            variant="ghost"
            size="xs"
            onClick={handleDiscard}
            disabled={!isDirty || saving}
          >
            {TEXT.common.discard}
          </Button>
          <Button
            variant="primary"
            size="xs"
            disabled={!isDirty || saving}
            onClick={handleSave}
          >
            {saving ? TEXT.common.saving : TEXT.common.save}
          </Button>
          <Button
            variant="link"
            size="xs"
            className="ml-2"
            onClick={() => downloadFile(entry.path, entry.name)}
          >
            ⬇ {TEXT.common.download}
          </Button>
          <Button variant="ghost" size="xs" onClick={onClose}>
            {TEXT.common.close}
          </Button>
        </div>
      }
    >
      {loading ? (
        <div className="flex h-full items-center justify-center text-muted">
          Cargando…
        </div>
      ) : (
        <Textarea
          variant="editor"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          spellCheck={false}
        />
      )}
    </ViewerPanel>
  );
}
