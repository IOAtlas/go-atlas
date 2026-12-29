"use client";

import { useEffect, useRef, useState } from "react";
import { CornerDownLeftIcon, SearchIcon, XIcon } from "lucide-react";
import { GoKindIcon } from "@/components/go-kind-icon";
import { entryKind, entrySubtitle, GO_ENTRY_KIND_LABELS } from "@/lib/go-docs-utils";
import type { GoDocEntry, GoEntriesResponse } from "@/lib/go-docs-types";

interface SearchDialogProps {
  popularEntries: GoDocEntry[];
  onClose: () => void;
  onSelect: (entry: GoDocEntry) => void;
  onViewAll: (query: string) => void;
}

const RESULT_LIMIT = 8;

export function SearchDialog({ popularEntries, onClose, onSelect, onViewAll }: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GoDocEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          q: trimmed,
          limit: String(RESULT_LIMIT),
        });
        const response = await fetch(`/api/go/entries?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        const payload = (await response.json()) as GoEntriesResponse;
        if (controller.signal.aborted) return;
        setResults(payload.entries);
        setSelected(0);
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(caught instanceof Error ? caught.message : "Search failed");
        setResults([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 140);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const trimmedQuery = query.trim();
  const visibleResults = trimmedQuery ? results : popularEntries;
  const showError = trimmedQuery ? error : null;
  const showLoading = Boolean(trimmedQuery && loading);
  const showEmpty = !showError && !showLoading && visibleResults.length === 0;

  const move = (step: number) => {
    if (visibleResults.length === 0) return;
    setSelected((current) => {
      const base = Math.min(current, visibleResults.length - 1);
      return (base + step + visibleResults.length) % visibleResults.length;
    });
  };

  const openResult = (entry: GoDocEntry | undefined) => {
    if (!entry) return;
    onSelect(entry);
    onClose();
  };

  return (
    <div className="search-backdrop">
      <button
        type="button"
        className="search-backdrop-button"
        onClick={onClose}
        aria-label="Close search"
      />
      <dialog open className="search-dialog" aria-modal="true" aria-label="Search Go APIs">
        <label className="search-field">
          <SearchIcon className="size-5" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
              setError(null);
            }}
            placeholder="Search packages, types, functions…"
            aria-label="Search Go APIs"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                move(1);
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                move(-1);
              } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                openResult(visibleResults[selected]);
              }
            }}
          />
          <button
            type="button"
            className="search-close"
            onClick={onClose}
            aria-label="Close search"
          >
            <XIcon className="size-4" />
          </button>
        </label>

        <div className="search-results">
          <p className="small-label">{trimmedQuery ? "Search results" : "Popular APIs"}</p>
          {showError ? <div className="empty py-8">{showError}</div> : null}
          {showLoading ? <div className="empty py-8">Searching…</div> : null}
          {showEmpty ? (
            <div className="empty py-8">No matching APIs. Try another package or symbol.</div>
          ) : null}
          {!showError &&
            !showLoading &&
            visibleResults.map((entry, index) => {
              const kind = entryKind(entry);
              return (
                <button
                  key={`${entry.path}-${entry.name}`}
                  type="button"
                  className={`search-option ${selected === index ? "selected" : ""}`}
                  onMouseMove={() => setSelected(index)}
                  onClick={() => openResult(entry)}
                >
                  <GoKindIcon kind={kind} className="category-icon size-[18px]" />
                  <span className="search-option-main">
                    <strong>{entry.name}</strong>
                    <span>{entrySubtitle(entry)}</span>
                  </span>
                  <span className="hidden sm:block">{GO_ENTRY_KIND_LABELS[kind]}</span>
                  <CornerDownLeftIcon
                    className={`size-4 ${selected === index ? "" : "invisible"}`}
                  />
                </button>
              );
            })}
        </div>
        <button
          type="button"
          className="search-more"
          onClick={() => {
            onViewAll(query);
            onClose();
          }}
        >
          {trimmedQuery ? "View all matching APIs →" : "Browse all APIs →"}
        </button>
      </dialog>
    </div>
  );
}
