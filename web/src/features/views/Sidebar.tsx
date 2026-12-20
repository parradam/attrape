import { ViewLinks } from "./ViewLink";
import { views, type View } from "./views";

type Props = {
  current: View;
  onNavigate: (path: string) => void;
  onShowShortcuts: () => void;
};

// Sidebar lists every view on desktop. Mobile uses ViewMenu instead.
export function Sidebar({ current, onNavigate, onShowShortcuts }: Props) {
  return (
    <nav
      aria-label="Views"
      className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sidebar px-3 pt-16 pb-4 md:flex"
    >
      <ViewLinks views={views} current={current} onNavigate={onNavigate} />
      <button
        type="button"
        onClick={onShowShortcuts}
        className="mt-auto flex items-center justify-between rounded-row px-2.5 py-1.5 text-left text-sm text-muted hover:bg-line/40"
      >
        Keyboard shortcuts
        <kbd aria-hidden="true" className="font-sans text-xs">
          ?
        </kbd>
      </button>
    </nav>
  );
}
