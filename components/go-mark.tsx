export function GoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
      <circle cx="10.8" cy="12.8" r="3.1" fill="currentColor" />
      <circle cx="25.2" cy="12.8" r="3.1" fill="currentColor" />
      <path
        d="M10.8 17.1C10.8 11.1 14.4 7.5 18 7.5s7.2 3.6 7.2 9.6v5.6c0 4.5-3.1 7.3-7.2 7.3s-7.2-2.8-7.2-7.3v-5.6Z"
        fill="currentColor"
      />
      <ellipse cx="14.4" cy="18.1" rx="2.8" ry="3.1" fill="var(--background)" />
      <ellipse cx="21.6" cy="18.1" rx="2.8" ry="3.1" fill="var(--background)" />
      <circle cx="15" cy="18.9" r="1.05" fill="currentColor" />
      <circle cx="22.2" cy="18.9" r="1.05" fill="currentColor" />
      <ellipse cx="18" cy="22.1" rx="2.2" ry="1.45" fill="var(--background)" />
      <path d="M16.5 25h3v2.2a1.5 1.5 0 0 1-3 0V25Z" fill="currentColor" />
      <path d="M18 22.2v2.4" stroke="var(--background)" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}
