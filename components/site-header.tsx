"use client";

import { Menu } from "@base-ui/react/menu";
import { ChevronDownIcon, MoonIcon, SearchIcon, SunIcon, TagIcon } from "lucide-react";
import { GoKindIcon } from "@/components/go-kind-icon";
import { GO_ENTRY_KINDS, GO_ENTRY_KIND_PLURALS } from "@/lib/go-docs-utils";
import Link from "next/link";
import { GoMark } from "@/components/go-mark";

interface SiteHeaderProps {
  release: string;
  theme: "dark" | "light";
  onHome: () => void;
  onOpenLibraries: () => void;
  librariesActive: boolean;
  activeKind?: string;
  onOpenIndex: (kind: string) => void;
  onOpenSearch: () => void;
  onToggleTheme: () => void;
}

export function SiteHeader({
  release,
  theme,
  onHome,
  onOpenLibraries,
  librariesActive,
  activeKind,
  onOpenIndex,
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
          <Menu.Root modal={false}>
            <Menu.Trigger
              className="flex items-center gap-1 py-2"
              data-active={activeKind !== undefined}
            >
              API Reference
              <ChevronDownIcon className="size-4" aria-hidden="true" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner align="start" sideOffset={7} className="z-50">
                <Menu.Popup className="w-52 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none">
                  {GO_ENTRY_KINDS.map((kind) => (
                    <Menu.Item
                      key={kind}
                      aria-current={activeKind === kind ? "page" : undefined}
                      onClick={() => onOpenIndex(kind)}
                      className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-primary aria-[current=page]:text-primary"
                    >
                      <GoKindIcon kind={kind} />
                      {GO_ENTRY_KIND_PLURALS[kind]}
                    </Menu.Item>
                  ))}
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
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
            <svg aria-hidden="true" className="size-5" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.65 7.65 0 0 1 8 3.86c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}
