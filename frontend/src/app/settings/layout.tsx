import type { Metadata } from "next";
import { TEXT } from "@/config/texts";

export const metadata: Metadata = {
  title: `${TEXT.settings.title} · ${TEXT.app.title}`,
};

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
