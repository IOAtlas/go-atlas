export interface PatternFile {
  path: string;
  code: string;
}

function pattern(title: string, ...paths: string[]) {
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const files: PatternFile[] = (paths.length ? paths : [id.replaceAll("-", "_") + ".go"]).map(
    (path) => ({
      path,
      code: `var ${path.split("/").pop()?.replace(/\.go$/, "")}Pattern = "${title}"`,
    }),
  );
  return { id, title, files };
}

export const patternCategories = [
  {
    id: "creational",
    title: "Creational Patterns",
    summary: "Build and configure objects",
    patterns: [
      pattern(
        "Factory Method",
        "main.go",
        "factory/factory.go",
        "factory/product/product.go",
        "factory/product/widget.go",
      ),
      pattern(
        "Abstract Factory",
        "main.go",
        "factory.go",
        "products/button.go",
        "products/menu.go",
      ),
      pattern("Builder", "main.go", "builder.go", "product.go"),
      pattern("Prototype", "main.go", "prototype.go"),
      pattern("Singleton"),
    ],
  },
  {
    id: "structural",
    title: "Structural Patterns",
    summary: "Compose types and adapt interfaces",
    patterns: [
      pattern("Adapter", "main.go", "adapter.go", "legacy/client.go"),
      pattern("Bridge", "main.go", "bridge.go", "driver.go"),
      pattern("Composite", "main.go", "tree/node.go", "tree/leaf.go"),
      pattern("Decorator", "main.go", "handler.go", "middleware/logging.go"),
      pattern("Facade"),
      pattern("Flyweight"),
      pattern("Proxy"),
    ],
  },
  {
    id: "behavioral",
    title: "Behavioral Patterns",
    summary: "Coordinate how objects interact",
    patterns: [
      pattern("Strategy", "main.go", "strategy/strategy.go", "strategy/sort.go"),
      pattern("Chain of Responsibility"),
      pattern("Command"),
      pattern("Interpreter"),
      pattern("Iterator"),
      pattern("Mediator"),
      pattern("Memento"),
      pattern("Observer"),
      pattern("State"),
      pattern("Template Method"),
      pattern("Visitor"),
    ],
  },
  {
    id: "concurrency",
    title: "Concurrency Patterns",
    summary: "Coordinate goroutines and channels",
    patterns: [
      pattern("Worker Pool", "main.go", "pool/pool.go", "pool/worker.go", "pool/job.go"),
      pattern("Fan-In"),
      pattern("Fan-Out"),
      pattern("Pipeline"),
      pattern("Semaphore"),
      pattern("Publish / Subscribe"),
      pattern("Context Cancellation"),
    ],
  },
  {
    id: "idioms",
    title: "Go Idioms",
    summary: "Use Go conventions in everyday code",
    patterns: [
      pattern("Functional Options", "main.go", "client/client.go", "client/options.go"),
      pattern("Interface Guard"),
      pattern("Embedding"),
      pattern("Error Wrapping"),
      pattern("Graceful Shutdown"),
      pattern("Dependency Injection"),
    ],
  },
] as const;

export type PatternCategory = (typeof patternCategories)[number];

export function resolvePattern(categoryId?: string, patternId?: string) {
  const category = patternCategories.find((item) => item.id === categoryId) ?? patternCategories[0];
  const selected = category.patterns.find((item) => item.id === patternId) ?? category.patterns[0];
  return { category, selected };
}
