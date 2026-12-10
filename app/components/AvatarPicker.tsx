import { useId, useMemo, useState } from "react";
import type { AvatarSettings } from "~/lib/avatar";
import { type AvatarOptionKey, optionValues, renderAvatar, stepOption } from "~/lib/avatarStyle";
import { Avatar } from "./Avatar";
import { ChevronLeftIcon, ChevronRightIcon, RefreshIcon } from "./icons";

const FEATURES: { key: AvatarOptionKey; label: string }[] = [
  { key: "hair", label: "Hair" },
  { key: "eyes", label: "Eyes" },
  { key: "mouth", label: "Mouth" },
  { key: "glasses", label: "Glasses" },
  { key: "clothingColor", label: "Clothing colour" },
];

/** Short is fine: the seed only has to differ from the last one, not be secret. */
const randomSeed = () => Math.random().toString(36).slice(2, 10);

/**
 * The Pixel Art avatar at 96px, Shuffle (a new seed, every feature back to what it draws), and
 * previous / next for each feature. Controlled: the parent saves `value` with the profile.
 * The preview is decorative, so each change is also announced in words.
 */
export function AvatarPicker({
  handle,
  value,
  onChange,
}: {
  handle: string;
  value: AvatarSettings;
  onChange(next: AvatarSettings): void;
}) {
  const labelId = useId();
  const key = JSON.stringify(value);
  // What the preview shows, so the first press steps from the face on screen.
  const shown = useMemo(() => renderAvatar(JSON.parse(key)).shown, [key]);
  const [announcement, setAnnouncement] = useState("");

  function shuffle() {
    onChange({ seed: randomSeed(), options: {} });
    setAnnouncement("New avatar");
  }

  function step(feature: AvatarOptionKey, label: string, dir: 1 | -1) {
    const next = stepOption(value, feature, shown[feature], dir);
    const picked = next.options[feature]?.[0] ?? null;
    const values = optionValues(feature);
    onChange(next);
    setAnnouncement(
      picked === null ? `${label}: none` : `${label}: ${values.indexOf(picked) + 1} of ${values.length}`,
    );
  }

  return (
    <div className="avatar-picker" role="group" aria-labelledby={labelId}>
      <p id={labelId} className="avatar-picker__label">
        Avatar
      </p>
      <div className="avatar-picker__body">
        <div className="avatar-picker__preview">
          <Avatar handle={handle} avatar={key} image={null} size={96} />
          <button type="button" className="btn btn--secondary" onClick={shuffle}>
            <RefreshIcon />
            Shuffle
          </button>
        </div>
        <ul className="avatar-picker__rows">
          {FEATURES.map(({ key: feature, label }) => {
            const name = label.toLowerCase();
            return (
              <li key={feature} className="avatar-picker__row">
                <span className="avatar-picker__name">{label}</span>
                <button
                  type="button"
                  className="btn btn--secondary avatar-picker__step"
                  aria-label={`Previous ${name}`}
                  onClick={() => step(feature, label, -1)}
                >
                  <ChevronLeftIcon />
                </button>
                <button
                  type="button"
                  className="btn btn--secondary avatar-picker__step"
                  aria-label={`Next ${name}`}
                  onClick={() => step(feature, label, 1)}
                >
                  <ChevronRightIcon />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
