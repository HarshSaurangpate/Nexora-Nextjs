export default function Loader({
  fullScreen = false,
  text = 'Loading...',
}: {
  fullScreen?: boolean;
  text?: string;
}) {
  if (fullScreen) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-3">
        <span className="loading loading-spinner loading-lg text-indigo-600" />
        <p className="text-sm font-medium text-slate-500">{text}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-14 gap-3">
      <span className="loading loading-spinner loading-md text-indigo-600" />
      {text && <p className="text-sm text-slate-500">{text}</p>}
    </div>
  );
}
