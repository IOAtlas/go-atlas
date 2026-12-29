import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import PatternReadme from "./pattern-readme";

it("renders README headings, inline code, lists and GitHub tables without raw HTML", () => {
  const markdown = [
    "# 桥接模式",
    "",
    "使用 `Bridge`",
    "",
    "- 示例",
    "",
    "| File |",
    "| --- |",
    "| bridge.go |",
    "",
    "<script>alert(1)</script>",
  ].join("\n");
  const html = renderToStaticMarkup(<PatternReadme markdown={markdown} />);
  expect(html).toContain("<h1>桥接模式</h1>");
  expect(html).toContain("<code>Bridge</code>");
  expect(html).toContain("<li>示例</li>");
  expect(html).toContain("<td>bridge.go</td>");
  expect(html).not.toContain("<script");
});
