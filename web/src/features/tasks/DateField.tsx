import type { RefObject } from "react";
import { CrossIcon } from "../../components/icons";

type Props = {
  label: "Do" | "Due";
  // value is a day as YYYY-MM-DD, or "" for none.
  value: string;
  onChange: (value: string) => void;
  ref: RefObject<HTMLInputElement | null>;
};

// DateField is a labelled date picker, with a × to clear a date that's set.
export function DateField({ label, value, onChange, ref }: Props) {
  return (
    <div className="flex items-center gap-1">
      <label className="flex items-center gap-2 text-sm text-note">
        <span className="w-7">{label}</span>
        <input
          ref={ref}
          type="date"
          // Four-digit years only, which is all the server accepts.
          max="9999-12-31"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 rounded-row border border-line bg-transparent px-2 text-sm text-ink outline-none focus:border-accent"
        />
      </label>
      {value && (
        <button
          type="button"
          aria-label={`Clear ${label} date`}
          // Keep focus in the card, so the press doesn't also save it on blur.
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            // The button goes once the date is cleared, so don't lose the focus.
            if (document.activeElement === e.currentTarget) ref.current?.focus();
            onChange("");
          }}
          className="grid size-8 place-items-center text-muted hover:text-ink"
        >
          <CrossIcon className="size-4" />
        </button>
      )}
    </div>
  );
}
