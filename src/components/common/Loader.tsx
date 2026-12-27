export default function Loader({
  fullScreen = false,
  text = 'Loading...',
}: {
  fullScreen?: boolean;
  text?: string;
}) {
  if (fullScreen) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[var(--nx-bg-primary)] gap-3">
        <span className="loading loading-spinner loading-lg text-[var(--nx-accent-text)]" />
        <p className="text-sm font-medium text-[var(--nx-text-secondary)]">{text}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-14 gap-3">
      <span className="loading loading-spinner loading-md text-[var(--nx-accent-text)]" />
      {text && <p className="text-sm text-[var(--nx-text-secondary)]">{text}</p>}
    </div>
  );
}
