import { useMemo } from "react";
import { parseAvatarSettings } from "~/lib/avatar";
import { renderAvatar } from "~/lib/avatarStyle";

/**
 * A reader's picture in a round frame: their photo when `image` is set, otherwise their Pixel Art
 * avatar, drawn in the browser from `avatar` (null: seeded by the handle). Decorative (`alt=""`):
 * the handle always sits beside it. A deleted comment has no handle and gets the empty frame, so
 * the thread stays aligned.
 */
export function Avatar({
  handle,
  avatar,
  image,
  size,
}: {
  handle: string | null;
  avatar: string | null;
  image: string | null;
  size: 28 | 32 | 96;
}) {
  // One stable string per (seed, options), so a re-render doesn't redraw the SVG.
  const key = handle === null || image ? null : JSON.stringify(parseAvatarSettings(avatar, handle));
  const pixelArt = useMemo(() => (key === null ? null : renderAvatar(JSON.parse(key)).uri), [key]);
  const src = image || pixelArt;

  return (
    <span className={`user-avatar user-avatar--${size}`}>
      {src && <img src={src} alt="" width={size} height={size} decoding="async" />}
    </span>
  );
}
