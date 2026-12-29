"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpenIcon, BlocksIcon, TerminalIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { patternCategories, recipes, type ExampleTopic } from "@/lib/go-examples";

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
  onOpenExample,
}: {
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
  const examples = "examples" in topic ? topic.examples : [topic];
  const [example, setExample] = useState(examples[0]);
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
        {"examples" in topic && (
          <div className="mt-4 flex flex-wrap gap-2">
            {examples.length === 1 ? (
              <h3 className="font-semibold text-primary">{example.title}</h3>
            ) : (
              examples.map((item) => (
                <button
                  type="button"
                  key={item.title}
                  className="rounded-lg border px-3 py-1.5 text-sm aria-pressed:border-primary aria-pressed:text-primary"
                  aria-pressed={item === example}
                  onClick={() => setExample(item)}
                >
                  {item.title}
                </button>
              ))
            )}
          </div>
        )}
        <p>{example.description}</p>
        <pre>
          <code>{example.code}</code>
        </pre>
      </article>
    </dialog>
  );
}
