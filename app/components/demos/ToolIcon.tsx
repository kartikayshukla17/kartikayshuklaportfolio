import { PikaIcon, type PikaIconProps } from "@pikaicons/react";

/** A quiet icon button for a window's toolbar (a search, a share), so the title sits left the way
 * a unified macOS toolbar puts it. Filler: nothing in a demo presses it. */
export function ToolIcon({ icon }: { icon: PikaIconProps["icon"] }) {
  return (
    <span className="dm-tool" aria-hidden>
      <PikaIcon icon={icon} size={16} strokeWidth={(1.5 * 24) / 16} />
    </span>
  );
}
