export default function Footer() {
  return (
    <footer className="border-t border-[var(--nx-border)] bg-[var(--nx-bg-secondary)] px-6 py-3 text-xs text-[var(--nx-text-secondary)] flex flex-col sm:flex-row items-center justify-between gap-2">
      <span>
        © {new Date().getFullYear()} <strong className="text-[var(--nx-text-primary)]">NEXORA</strong>. All rights reserved.
      </span>
      <span className="text-[var(--nx-accent-text)] font-medium">
        Learn Beyond Boundaries.
      </span>
    </footer>
  );
}
