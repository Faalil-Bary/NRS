import { MEDIUM_LABELS, type Medium } from "@/lib/constants";

const MEDIUM_STYLES: Record<Medium, string> = {
  ENGLISH: "bg-sky-50 text-sky-800 border-sky-200",
  SINHALA: "bg-amber-50 text-amber-800 border-amber-200",
  TAMIL: "bg-purple-50 text-purple-800 border-purple-200",
};

export function MediumBadge({
  medium,
  size = "sm",
}: {
  medium: string;
  size?: "xs" | "sm";
}) {
  const key = medium.toUpperCase() as Medium;
  const label = MEDIUM_LABELS[key] ?? medium;
  const style = MEDIUM_STYLES[key] ?? "bg-slate-100 text-slate-700 border-slate-200";
  const padding = size === "xs" ? "px-1.5 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs";

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium ${style} ${padding}`}
    >
      {label}
    </span>
  );
}
