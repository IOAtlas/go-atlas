import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { patternCategories, type PatternFile } from "../lib/go-patterns";

const repository = "https://github.com/senghoo/golang-design-pattern";
const checkout = mkdtempSync(join(tmpdir(), "go-atlas-patterns-"));

function git(...args: string[]) {
  return execFileSync("git", args, { cwd: checkout, encoding: "utf8" });
}

function fileOrder(path: string) {
  if (path.endsWith(".md")) return 2;
  return path.endsWith("_test.go") ? 1 : 0;
}

try {
  git("clone", "--quiet", "--bare", "--depth=1", repository + ".git", ".");
  const commit = git("rev-parse", "HEAD").trim();
  const license = git("show", "HEAD:LICENSE");
  if (!license.startsWith("MIT License"))
    throw new Error("Review the upstream license before syncing.");

  const entries = git("ls-tree", "-r", "--name-only", "-z", "HEAD").split("\0");
  const directories = new Map<string, string>();
  for (const entry of entries) {
    const directory = entry.split("/")[0];
    if (!/^\d+_/.test(directory)) continue;
    const id = directory.replace(/^\d+_/, "").replaceAll("_", "-");
    if (directories.has(id) && directories.get(id) !== directory) {
      throw new Error(`Multiple source directories match ${id}`);
    }
    directories.set(id, directory);
  }

  const patterns: Record<string, { directory: string; files: PatternFile[] }> = {};
  for (const category of patternCategories) {
    for (const pattern of category.patterns) {
      if ("files" in pattern) continue;
      const { id } = pattern;
      const directory = directories.get(id);
      if (!directory || patterns[id]) throw new Error(`Missing or duplicate mapping for ${id}`);

      const files = entries
        .filter((path) => path.startsWith(directory + "/") && /(?:\.go|\/README\.md)$/.test(path))
        .map((path) => ({
          path: path.slice(directory.length + 1),
          code: git("show", "HEAD:" + path),
        }))
        .sort((a, b) => fileOrder(a.path) - fileOrder(b.path));
      if (
        !files.some((file) => fileOrder(file.path) === 0) ||
        files.some((file) => !file.code.trim())
      ) {
        throw new Error(`Missing implementation or empty file in ${directory}`);
      }
      patterns[id] = { directory, files };
      console.log(`${category.id}/${id} <- ${directory} (${files.length} files)`);
    }
  }

  mkdirSync("data", { recursive: true });
  mkdirSync("public/licenses", { recursive: true });
  writeFileSync("public/licenses/golang-design-pattern.txt", license);
  writeFileSync(
    "data/patterns.json",
    JSON.stringify({ repository, commit, patterns }, null, 2) + "\n",
  );
  console.log(`Synced ${Object.keys(patterns).length} patterns from ${commit}`);
} finally {
  rmSync(checkout, { recursive: true, force: true });
}
