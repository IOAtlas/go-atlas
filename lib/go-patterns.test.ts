import { describe, expect, it } from "vite-plus/test";
import snapshot from "../data/patterns.json";
import { patternCategories, resolvePattern } from "./go-patterns";

describe("design pattern snapshot", () => {
  it("keeps the local categories, default selections and deep links", () => {
    expect(patternCategories.map(({ id, patterns }) => [id, patterns[0].id])).toEqual([
      ["creational", "factory-method"],
      ["structural", "adapter"],
      ["behavioral", "strategy"],
      ["concurrency", "worker-pool"],
      ["idioms", "functional-options"],
    ]);
    for (const category of patternCategories) {
      for (const pattern of category.patterns) {
        expect(resolvePattern(category.id, pattern.id).selected).toBe(pattern);
      }
    }
  });

  it("maps each repository pattern once, with implementation before tests and notes", () => {
    const ids: string[] = [];
    for (const category of patternCategories) {
      for (const pattern of category.patterns) {
        if (!("files" in pattern)) ids.push(pattern.id);
      }
    }
    expect(Object.keys(snapshot.patterns)).toEqual(ids);
    expect(snapshot.commit).toMatch(/^[a-f0-9]{40}$/);
    for (const [id, { directory, files }] of Object.entries(snapshot.patterns)) {
      expect(directory.replace(/^\d+_/, "").replaceAll("_", "-")).toBe(id);
      expect(files[0].path).toMatch(/\.go$/);
      expect(files[0].path).not.toMatch(/_test\.go$/);
      expect(files.some(({ path }) => path.endsWith("_test.go"))).toBe(true);
      for (const { path, code } of files) {
        if (path.endsWith(".go")) expect(code).toMatch(/^package \w+/m);
        else expect(path).toBe("README.md");
      }
    }
  });
});
