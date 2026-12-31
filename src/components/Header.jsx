export function Wordmark({ className = '' }) {
  return (
    <a href="#/" className={`flex items-center gap-2.5 text-[17px] font-[480] tracking-[-0.03em] ${className}`}>
      <svg viewBox="0 0 20 26" className="h-6" fill="none" aria-hidden="true">
        <path d="M1.7.8h16.6v17.4H1.7z" stroke="currentColor" strokeWidth="1.5" />
        <path d="M1.7 25.2v-2.8M5.9 25.2v-2.8M14.1 25.2v-2.8M18.3 25.2v-2.8" stroke="currentColor" strokeWidth="1.4" />
        <path d="M10 25.6v-4.8" stroke="#E34B36" strokeWidth="2" />
      </svg>
      TimeFrame
    </a>
  );
}

export default function Header({ center, children }) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 bg-white px-5 pt-[env(safe-area-inset-top)] sm:px-8">
      <Wordmark className="lg:flex-1" />
      {center}
      <div className="flex items-center justify-end gap-1 lg:flex-1">{children}</div>
    </header>
  );
}
