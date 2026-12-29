"use client";

import { Menu } from "@base-ui/react/menu";
import type { ReactNode } from "react";
import { patternCategories } from "@/lib/go-patterns";
import {
  BoxIcon,
  BlocksIcon,
  WorkflowIcon,
  NetworkIcon,
  CodeIcon,
  ChevronDownIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
  TagIcon,
} from "lucide-react";
import { GoKindIcon } from "@/components/go-kind-icon";
import { GO_ENTRY_KINDS, GO_ENTRY_KIND_PLURALS } from "@/lib/go-docs-utils";
import Link from "next/link";
import { GitHubIcon } from "@/components/github-icon";
import { GoMark } from "@/components/go-mark";

interface SiteHeaderProps {
  release: string;
  theme: "dark" | "light";
  onHome: () => void;
  onOpenLibraries: () => void;
  librariesActive: boolean;
  activeKind?: string;
  onOpenIndex: (kind: string) => void;
  activeCategory?: string;
  onOpenPatterns: (category: string) => void;
  onOpenSearch: () => void;
  onToggleTheme: () => void;
}

const patternIcons = {
  creational: BoxIcon,
  structural: BlocksIcon,
  behavioral: WorkflowIcon,
  concurrency: NetworkIcon,
  idioms: CodeIcon,
};

function HeaderMenu({
  title,
  items,
}: {
  title: string;
  items: { label: string; icon: ReactNode; active?: boolean; open: () => void }[];
}) {
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        className="flex items-center gap-1 py-2"
        data-active={items.some((item) => item.active)}
      >
        {title}
        <ChevronDownIcon className="size-4" aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="start" sideOffset={7} className="z-50">
          <Menu.Popup className="min-w-52 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none">
            {items.map((item) => (
              <Menu.Item
                key={item.label}
                aria-current={item.active ? "page" : undefined}
                onClick={item.open}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-primary aria-[current=page]:text-primary"
              >
                {item.icon}
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function SiteHeader({
  release,
  theme,
  onHome,
  onOpenLibraries,
  librariesActive,
  activeKind,
  onOpenIndex,
  activeCategory,
  onOpenPatterns,
  onOpenSearch,
  onToggleTheme,
}: SiteHeaderProps) {
  const themeLabel = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  return (
    <header className="site-header">
      <div className="frame header-inner">
        <button type="button" className="wordmark" onClick={onHome} aria-label="Go Atlas home">
          <GoMark className="wordmark-mark" />
          <span>Go Atlas</span>
        </button>
        <nav aria-label="Main navigation" className="library-nav">
          <Link
            href="/?view=libraries"
            prefetch={false}
            aria-current={librariesActive ? "page" : undefined}
            onNavigate={(event) => {
              event.preventDefault();
              onOpenLibraries();
            }}
          >
            Standard Library
          </Link>
          <HeaderMenu
            title="API Reference"
            items={GO_ENTRY_KINDS.map((kind) => ({
              label: GO_ENTRY_KIND_PLURALS[kind],
              icon: <GoKindIcon kind={kind} />,
              active: activeKind === kind,
              open: () => onOpenIndex(kind),
            }))}
          />
          <HeaderMenu
            title="Design Patterns"
            items={patternCategories.map((category) => {
              const Icon = patternIcons[category.id];
              return {
                label: category.title,
                icon: <Icon className="size-[18px]" aria-hidden="true" />,
                active: activeCategory === category.id,
                open: () => onOpenPatterns(category.id),
              };
            })}
          />
        </nav>
        <div className="header-actions">
          <button
            type="button"
            className="header-icon-button"
            onClick={onOpenSearch}
            aria-label="Search Go APIs"
            title="Search APIs"
          >
            <SearchIcon className="size-[18px]" />
          </button>
          {release && release !== "unavailable" && release !== "unknown" ? (
            <span className="header-release" title="Go standard library version">
              <TagIcon aria-hidden="true" className="size-[1.15em]" />
              Go {release}
            </span>
          ) : null}
          <span className="header-divider" aria-hidden="true" />
          <button
            type="button"
            className="header-icon-button"
            onClick={onToggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
          >
            {theme === "dark" ? (
              <SunIcon className="size-[19px]" />
            ) : (
              <MoonIcon className="size-[19px]" />
            )}
          </button>
          <a
            href="https://github.com/IOAtlas/go-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="header-icon-button"
            aria-label="Go Atlas on GitHub"
            title="IOAtlas/go-atlas on GitHub"
          >
            <GitHubIcon className="size-5" />
          </a>
        </div>
      </div>
    </header>
  );
}
