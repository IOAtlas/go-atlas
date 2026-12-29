export interface PatternFile {
  path: string;
  code: string;
}

function pattern(title: string) {
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return { id, title };
}

export const patternCategories = [
  {
    id: "creational",
    title: "Creational Patterns",
    summary: "Build and configure objects",
    patterns: [
      pattern("Factory Method"),
      pattern("Abstract Factory"),
      pattern("Builder"),
      pattern("Prototype"),
      pattern("Singleton"),
      pattern("Simple Factory"),
    ],
  },
  {
    id: "structural",
    title: "Structural Patterns",
    summary: "Compose types and adapt interfaces",
    patterns: [
      pattern("Adapter"),
      pattern("Bridge"),
      pattern("Composite"),
      pattern("Decorator"),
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
      pattern("Strategy"),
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
] as const;

export type PatternCategory = (typeof patternCategories)[number];

export function resolvePattern(categoryId?: string, patternId?: string) {
  const category = patternCategories.find((item) => item.id === categoryId) ?? patternCategories[0];
  const selected = category.patterns.find((item) => item.id === patternId) ?? category.patterns[0];
  return { category, selected };
}
