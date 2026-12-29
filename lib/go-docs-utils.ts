import type { GoDocEntry, GoEntryKind } from "./go-docs-types";

export const GO_ENTRY_KINDS: GoEntryKind[] = ["package", "type", "func", "method", "constant"];

export const GO_ENTRY_KIND_LABELS: Record<GoEntryKind, string> = {
  package: "Package",
  type: "Type",
  func: "Function",
  method: "Method",
  constant: "Constant",
  variable: "Variable",
};

export const GO_ENTRY_KIND_PLURALS: Record<GoEntryKind, string> = {
  package: "Packages",
  type: "Types",
  func: "Functions",
  method: "Methods",
  constant: "Constants",
  variable: "Variables",
};

export function classifyGoEntry(entry: Pick<GoDocEntry, "name" | "path">): GoEntryKind {
  const [, fragment] = entry.path.split("#");
  if (!fragment) return "package";
  if (fragment === "pkg-constants") return "constant";
  if (fragment === "pkg-variables") return "variable";
  if (entry.name.endsWith("()")) {
    return fragment.includes(".") ? "method" : "func";
  }
  return "type";
}

export function entryKind(entry: GoDocEntry): GoEntryKind {
  return entry.kind ?? classifyGoEntry(entry);
}

export function entryPackagePath(entry: GoDocEntry): string {
  return entry.path.split("#")[0] ?? "";
}

export function displayEntryPath(entry: GoDocEntry): string {
  const pagePath = entryPackagePath(entry);
  return packagePathFromPage(pagePath) || "std";
}

export function entrySubtitle(entry: GoDocEntry): string {
  return entryKind(entry) === "package" ? "Go standard library package" : displayEntryPath(entry);
}

export function packagePathFromPage(pagePath: string): string {
  const value = pagePath.replace(/\/index$/, "");
  return value === "index" ? "" : value;
}

export function packageTitleFromPath(pagePath: string): string {
  return packagePathFromPage(pagePath) || "Go standard library";
}

export function pkgGoDevUrlForEntry(entry: GoDocEntry): string {
  const [pagePath, fragment] = entry.path.split("#");
  const pkg = packagePathFromPage(pagePath || "index");
  return `https://pkg.go.dev/${pkg}${fragment ? `#${fragment}` : ""}`;
}

export function pkgGoDevUrlForSelection(pagePath: string, fragment: string | null): string {
  const pkg = packagePathFromPage(pagePath);
  return `https://pkg.go.dev/${pkg}${fragment ? `#${fragment}` : ""}`;
}
