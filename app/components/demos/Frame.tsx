import type { ReactNode } from "react";
import { Text, Window, type Layout } from "./kit";

/**
 * The screen a demo happens on. Wide, a desktop window from the kit. Compact (a phone's column),
 * the same screen as a phone shows it: no traffic lights, a header with the title and its one
 * action, the surface running off the bottom. A macOS window squeezed to 326px reads as a squashed
 * app, so the compact design changes the frame, not just the size.
 */
export function Frame({ layout, title, toolbar, className, children }: { layout: Layout; title: string; toolbar?: ReactNode; className?: string; children: ReactNode }) {
  if (layout === "wide") {
    return (
      <Window title={title} toolbar={toolbar} className={className}>
        {children}
      </Window>
    );
  }
  return (
    <div className={`dm-screen${className ? ` ${className}` : ""}`}>
      <div className="dm-screen__bar">
        <Text className="dm-screen__title">{title}</Text>
        {toolbar}
      </div>
      <div className="dm-screen__body">{children}</div>
    </div>
  );
}
