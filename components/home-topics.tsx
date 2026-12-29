"use client";

import { useRef, useState } from "react";
import { BookOpenIcon, BlocksIcon, TerminalIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { patterns, recipes } from "@/lib/go-examples";

const reference = [
  { title: "Packages", summary: "Browse top-level Go packages", kind: "package" },
  { title: "Types", summary: "Explore structs and interfaces", kind: "type" },
  { title: "Functions", summary: "Find package-level functions", kind: "func" },
  { title: "Methods", summary: "Find methods by receiver type", kind: "method" },
  { title: "Constants", summary: "Browse constants by package", kind: "constant" },
];

const topics = [
  { title: "API Reference", icon: BookOpenIcon, items: reference, color: "var(--primary)" },
  { title: "Design Patterns", icon: BlocksIcon, items: patterns, color: "var(--purple)" },
  { title: "Go in Practice", icon: TerminalIcon, items: recipes, color: "var(--orange)" },
];

export function HomeTopics({ onOpenIndex }: { onOpenIndex: (kind: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [example, setExample] = useState<(typeof patterns)[number] | null>(null);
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
                setExample(item);
                dialog.current?.showModal();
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
      <dialog
        ref={dialog}
        aria-labelledby="example-title"
        className="example-dialog"
        closedby="any"
        onClose={() => setExample(null)}
      >
        <article>
          <header>
            <h2 id="example-title">{example?.title}</h2>
            <button
              type="button"
              aria-label="Close example"
              className="header-icon-button"
              onClick={() => dialog.current?.close()}
            >
              <XIcon className="size-5" />
            </button>
          </header>
          <p>{example?.description}</p>
          <pre>
            <code>{example?.code}</code>
          </pre>
        </article>
      </dialog>
    </div>
  );
}
