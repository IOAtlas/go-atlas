"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { BookOpenIcon, ChevronRightIcon, FolderIcon, PanelLeftIcon, XIcon } from "lucide-react";
import hljs from "highlight.js/lib/core";
import go from "highlight.js/lib/languages/go";
import { GitHubIcon } from "@/components/github-icon";
import { GoMark } from "@/components/go-mark";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PatternCategory, PatternFile } from "@/lib/go-patterns";
import snapshot from "@/data/patterns.json";
import styles from "./pattern-workspace.module.css";

hljs.registerLanguage("go", go);

const PatternReadme = dynamic(() => import("./pattern-readme"), {
  loading: () => <Spinner className="m-auto" />,
});

type Pattern = PatternCategory["patterns"][number];
const sources: Record<string, { directory: string; files: PatternFile[] }> = snapshot.patterns;

function FileIcon({ path }: { path: string }) {
  return path.endsWith(".md") ? <BookOpenIcon aria-hidden="true" /> : <GoMark />;
}

export function PatternWorkspace({
  category,
  selected,
  onSelect,
}: {
  category: PatternCategory;
  selected: Pattern;
  onSelect: (id: string) => void;
}) {
  return (
    <section className={`frame ${styles.workspace}`}>
      <h1>{category.title}</h1>
      <Editor
        key={selected.id}
        pattern={selected}
        patterns={category.patterns}
        onSelect={onSelect}
      />
    </section>
  );
}

interface TreeProps {
  files: PatternFile[];
  active?: string;
  onOpen: (file: PatternFile) => void;
  prefix?: string;
}

function FileTree({ files, active, onOpen, prefix = "" }: TreeProps) {
  const folders = new Map<string, PatternFile[]>();
  const leaves: PatternFile[] = [];
  for (const file of files) {
    const relative = file.path.slice(prefix.length);
    const split = relative.indexOf("/");
    if (split === -1) {
      leaves.push(file);
      continue;
    }
    const folder = relative.slice(0, split);
    const children = folders.get(folder) ?? [];
    children.push(file);
    folders.set(folder, children);
  }
  return (
    <ul>
      {leaves.map((file) => (
        <li key={file.path}>
          <button
            type="button"
            aria-current={active === file.path ? "true" : undefined}
            title={file.path}
            onClick={() => onOpen(file)}
          >
            <FileIcon path={file.path} />
            <span>{file.path.slice(prefix.length)}</span>
          </button>
        </li>
      ))}
      {Array.from(folders, ([folder, children]) => {
        const path = prefix + folder + "/";
        return (
          <li key={path}>
            <details open>
              <summary>
                <ChevronRightIcon />
                <FolderIcon />
                {folder}
              </summary>
              <FileTree files={children} active={active} onOpen={onOpen} prefix={path} />
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function Editor({
  pattern,
  patterns,
  onSelect,
}: {
  pattern: Pattern;
  patterns: readonly Pattern[];
  onSelect: (id: string) => void;
}) {
  const source = sources[pattern.id];
  const { files } = source;
  const [tabs, setTabs] = useState(files);
  const [active, setActive] = useState<PatternFile | undefined>(files[0]);
  const [treeOpen, setTreeOpen] = useState(false);
  const tabRef = useRef<HTMLButtonElement>(null);
  const treeRef = useRef<HTMLElement>(null);
  const patternItems = patterns.map((item) => ({ value: item.id, label: item.title }));

  useEffect(() => {
    if (!treeOpen) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") setTreeOpen(false);
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [treeOpen]);

  useEffect(() => {
    tabRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    const current = treeRef.current?.querySelector('[aria-current="true"]');
    let parent = current?.closest("details");
    while (parent) {
      parent.open = true;
      parent = parent.parentElement?.closest("details");
    }
  }, [active]);

  function openFile(file: PatternFile) {
    if (!tabs.includes(file)) setTabs([...tabs, file]);
    setActive(file);
    setTreeOpen(false);
  }

  function closeFile(file: PatternFile) {
    const next = tabs.filter((item) => item !== file);
    setTabs(next);
    if (active === file) setActive(next[Math.min(tabs.indexOf(file), next.length - 1)]);
  }

  return (
    <div className={styles.editor} data-tree-open={treeOpen}>
      <aside ref={treeRef} className={styles.tree} aria-label="Pattern files">
        <div className={styles.treeHeader}>
          <Select
            items={patternItems}
            value={pattern.id}
            onValueChange={(value) => {
              if (value) onSelect(value);
            }}
          >
            <SelectTrigger className={styles.patternSelect} aria-label="Select design pattern">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {patterns.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Badge
            variant="secondary"
            className={styles.patternCount}
            title="Patterns in this category"
          >
            {patterns.length}
          </Badge>
        </div>
        <FileTree files={files} active={active?.path} onOpen={openFile} />
      </aside>
      <div className={styles.viewer}>
        <div className={styles.bar}>
          <button
            type="button"
            className={styles.toggle}
            aria-label="Toggle files"
            aria-expanded={treeOpen}
            onClick={() => setTreeOpen(!treeOpen)}
          >
            <PanelLeftIcon />
          </button>
          <div className={styles.tabs} role="tablist" aria-label="Open files">
            {tabs.map((file, index) => (
              <div key={file.path} className={styles.tab} data-active={active === file}>
                <button
                  type="button"
                  role="tab"
                  title={file.path}
                  aria-label={file.path}
                  aria-selected={active === file}
                  aria-controls="file-preview"
                  tabIndex={active === file ? 0 : -1}
                  ref={active === file ? tabRef : undefined}
                  onClick={() => openFile(file)}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
                    event.preventDefault();
                    const offset = event.key === "ArrowRight" ? 1 : -1;
                    openFile(tabs[(index + offset + tabs.length) % tabs.length]);
                    requestAnimationFrame(() => tabRef.current?.focus());
                  }}
                >
                  <FileIcon path={file.path} />
                  {file.path.split("/").pop()}
                </button>
                <button
                  type="button"
                  aria-label={`Close ${file.path}`}
                  onClick={() => closeFile(file)}
                >
                  <XIcon />
                </button>
              </div>
            ))}
          </div>
        </div>
        <div
          id="file-preview"
          role="tabpanel"
          aria-label={active?.path ?? "No open files"}
          className={styles.preview}
        >
          {active ? (
            <>
              <div className={styles.path}>
                <span>
                  {pattern.id} / {active.path.split("/").join(" / ")}
                </span>
                <a
                  className={styles.sourceLink}
                  href={`${snapshot.repository}/blob/${snapshot.commit}/${source.directory}/${active.path}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${active.path} on GitHub`}
                  title="View on GitHub"
                >
                  <GitHubIcon />
                </a>
              </div>
              {active.path.endsWith(".md") ? (
                <PatternReadme key={active.path} markdown={active.code} />
              ) : (
                <pre className="pattern-code" key={active.path}>
                  <span aria-hidden="true" className={styles.lines}>
                    {active.code
                      .trimEnd()
                      .split("\n")
                      .map((_, index) => index + 1)
                      .join("\n")}
                  </span>
                  <code
                    dangerouslySetInnerHTML={{
                      __html: hljs.highlight(active.code, { language: "go" }).value,
                    }}
                  />
                </pre>
              )}
            </>
          ) : (
            <button
              type="button"
              className={styles.reopen}
              onClick={() => {
                setTabs(files);
                setActive(files[0]);
                setTreeOpen(false);
              }}
            >
              Reopen all files
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
