function normalizePath(path: string) {
  const absolute = path.startsWith("/");
  const stack: string[] = [];

  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      stack.pop();
      continue;
    }
    stack.push(part);
  }

  return `${absolute ? "/" : ""}${stack.join("/")}`;
}

export function resolveDir(current: string | undefined, target: string) {
  if (target.startsWith("/")) return normalizePath(target);
  return normalizePath(current ? `${current}/${target}` : target);
}
