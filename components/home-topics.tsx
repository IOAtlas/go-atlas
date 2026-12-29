"use client";

import { useEffect, useRef } from "react";
import { BookOpenIcon, BlocksIcon, TerminalIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { patternCategories } from "@/lib/go-patterns";
import { recipes, type ExampleTopic } from "@/lib/go-examples";

const reference = [
  { title: "Packages", summary: "Browse top-level Go packages", kind: "package" },
  { title: "Types", summary: "Explore structs and interfaces", kind: "type" },
  { title: "Functions", summary: "Find package-level functions", kind: "func" },
  { title: "Methods", summary: "Find methods by receiver type", kind: "method" },
  { title: "Constants", summary: "Browse constants by package", kind: "constant" },
];

const topics = [
  { title: "API Reference", icon: BookOpenIcon, items: reference, color: "var(--primary)" },
  { title: "Design Patterns", icon: BlocksIcon, items: patternCategories, color: "var(--purple)" },
  { title: "Go in Practice", icon: TerminalIcon, items: recipes, color: "var(--orange)" },
];

export function HomeTopics({
  onOpenIndex,
  onOpenPatterns,
  onOpenExample,
}: {
  onOpenPatterns: (category: string) => void;
  onOpenIndex: (kind: string) => void;
  onOpenExample: (topic: ExampleTopic) => void;
}) {
  return (
    <div className="frame home-body">
      {topics.map(({ title, icon: Icon, items, color }) => (
        <section
          key={title}
          className="panel topic"
          style={{ "--topic-color": color } as React.CSSProperties}
        >
          <h2>
            <Icon aria-hidden="true" />
            {title}
          </h2>
          {items.map((item) => (
            <button
              key={item.title}
              type="button"
              className="topic-link"
              onClick={() => {
                if ("kind" in item) return onOpenIndex(item.kind);
                if ("patterns" in item) return onOpenPatterns(item.id);
                onOpenExample(item);
              }}
            >
              <span>
                <strong>{item.title}</strong>
                <span>{item.summary}</span>
              </span>
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </button>
          ))}
        </section>
      ))}
    </div>
  );
}

export function ExampleDialog({ topic, onClose }: { topic: ExampleTopic; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="example-title"
      className="example-dialog"
      closedby="any"
      onClose={onClose}
    >
      <article>
        <header>
          <h2 id="example-title">{topic.title}</h2>
          <button
            type="button"
            aria-label="Close example"
            className="header-icon-button"
            onClick={() => dialog.current?.close()}
          >
            <XIcon className="size-5" />
          </button>
        </header>
        <p>{topic.description}</p>
        <pre>
          <code>{topic.code}</code>
        </pre>
      </article>
    </dialog>
  );
}
