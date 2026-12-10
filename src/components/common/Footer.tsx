export default function Footer() {
  return (
    <footer className="border-t border-slate-200/80 bg-white px-6 py-3 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
      <span>© {new Date().getFullYear()} EduSphere AI. All rights reserved.</span>
      <span>Built for modern digital classrooms</span>
    </footer>
  );
}
