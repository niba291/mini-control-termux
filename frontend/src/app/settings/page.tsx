"use client";

import { useRouter } from "next/navigation";
import { TEXT } from "@/config/texts";
import { Button } from "@/components/ui/buttons";
import SettingsPanel from "@/components/widget/settings-panel";

export default function SettingsPage() {
  const router = useRouter();

  const goBack = () => {
    const from = new URLSearchParams(window.location.search).get("from");
    if (from && from.startsWith("/")) {
      router.push(`/?path=${encodeURIComponent(from)}`);
      return;
    }
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-canvas text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3 md:px-6">
          <Button variant="ghost" size="xs" onClick={goBack}>
            <span aria-hidden="true">←</span>
            {TEXT.settings.back}
          </Button>
          <h1 className="text-base font-semibold text-foreground">
            {TEXT.settings.title}
          </h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
        <p className="mb-4 text-sm text-muted">{TEXT.settings.description}</p>
        <SettingsPanel />
      </main>
    </div>
  );
}
