export function buildBreadcrumbs(currentPath: string) {
  const parts = currentPath.split("/").filter(Boolean);
  const items: { name: string; path: string }[] = [];
  let acc = "";
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : `/${part}`;
    items.push({ name: part, path: acc });
  }
  return items;
}

export function getParentPath(path: string): string | null {
  const normalized = (path || "/").replace(/\/+$/, "") || "/";
  if (normalized === "/") return null;
  const parent = normalized.split("/").slice(0, -1).join("/") || "/";
  return parent;
}

export function joinPath(parent: string, name: string): string {
  const normalized = (parent || "/").replace(/\/+$/, "");
  return `${normalized}/${name}`;
}

export function isSameOrInside(targetPath: string, sourcePath: string): boolean {
  return targetPath === sourcePath || targetPath.startsWith(`${sourcePath}/`);
}
