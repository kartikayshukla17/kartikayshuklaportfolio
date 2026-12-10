/**
 * Every UI icon on the site comes from Pikaicons (free set). No other icon library.
 * Add new ones by importing from @pikaicons/core-free and wrapping them here,
 * so stroke width and sizing stay consistent.
 */
import { PikaIcon } from "@pikaicons/react";
import {
  ArrowRightIcon,
  ChevronDownIcon as PikaChevronDown,
  ChevronLeftIcon as PikaChevronLeft,
  ChevronRightIcon as PikaChevronRight,
  CopyCopiedIcon,
  CopyIcon as PikaCopy,
  GithubIcon as PikaGithub,
  HeartIcon as PikaHeart,
  HeartSolidIcon as PikaHeartSolid,
  LinkedinIcon as PikaLinkedin,
  MoonIcon as PikaMoon,
  MultipleCrossCancelIcon,
  PhotoImagePlusIcon,
  RefreshIcon as PikaRefresh,
  SunIcon as PikaSun,
} from "@pikaicons/core-free";

/**
 * Pikaicons are drawn on a 24-unit grid, so a stroke shrinks with the icon. stroke() converts the
 * width we want on screen into grid units: 1.5px beside regular (400) text, 2px beside medium (500).
 */
const GRID = 24;
const stroke = (px: number, size: number) => (px * GRID) / size;

/** Up-right arrow for outbound links. The free set has no diagonal arrow, so the right arrow is turned 45° in CSS (.arrow). */
export function ArrowUpRight() {
  return <PikaIcon icon={ArrowRightIcon} size={13} strokeWidth={stroke(2, 13)} className="arrow" />;
}

export function ArrowRight({ size = 15 }: { size?: number }) {
  return <PikaIcon icon={ArrowRightIcon} size={size} strokeWidth={stroke(1.5, size)} className="arrow-right" />;
}

/** The arrow on a select (SelectField). 1.5px, matching the regular-weight value beside it. */
export function ChevronDown() {
  return <PikaIcon icon={PikaChevronDown} size={16} strokeWidth={stroke(1.5, 16)} className="select__chevron" />;
}

export function SunIcon() {
  return <PikaIcon icon={PikaSun} size={20} strokeWidth={stroke(2, 20)} className="icon-sun" />;
}

export function MoonIcon() {
  return <PikaIcon icon={PikaMoon} size={20} strokeWidth={stroke(2, 20)} className="icon-moon" />;
}

export function CopyIcon() {
  return <PikaIcon icon={PikaCopy} size={18} strokeWidth={stroke(2, 18)} className="icon-copy" />;
}

export function CopiedIcon() {
  return <PikaIcon icon={CopyCopiedIcon} size={18} strokeWidth={stroke(2, 18)} className="icon-copied" />;
}

export function GitHubIcon() {
  return <PikaIcon icon={PikaGithub} size={20} strokeWidth={stroke(2, 20)} />;
}

export function LinkedInIcon() {
  return <PikaIcon icon={PikaLinkedin} size={20} strokeWidth={stroke(2, 20)} />;
}

/** The like button: outline at rest, solid once liked. */
export function HeartIcon({ filled = false, size = 16 }: { filled?: boolean; size?: number }) {
  return filled ? (
    <PikaIcon icon={PikaHeartSolid} size={size} className="icon-heart" />
  ) : (
    <PikaIcon icon={PikaHeart} size={size} strokeWidth={stroke(2, size)} className="icon-heart" />
  );
}

/** Close (×) for dialogs. 1.5px, like the chevron. */
export function CloseIcon({ size = 20 }: { size?: number }) {
  return <PikaIcon icon={MultipleCrossCancelIcon} size={size} strokeWidth={stroke(1.5, size)} className="icon-close" />;
}

/** Previous / next in the avatar picker. 1.5px, like the other chevrons. */
export function ChevronLeftIcon({ size = 16 }: { size?: number }) {
  return <PikaIcon icon={PikaChevronLeft} size={size} strokeWidth={stroke(1.5, size)} />;
}

export function ChevronRightIcon({ size = 16 }: { size?: number }) {
  return <PikaIcon icon={PikaChevronRight} size={size} strokeWidth={stroke(1.5, size)} />;
}

/** Shuffle in the avatar picker; beside a medium-weight label, so 2px. */
export function RefreshIcon({ size = 16 }: { size?: number }) {
  return <PikaIcon icon={PikaRefresh} size={size} strokeWidth={stroke(2, size)} />;
}

/** Upload a photo in the avatar picker; a medium-weight button label, so 2px like Shuffle. */
export function PhotoUploadIcon({ size = 16 }: { size?: number }) {
  return <PikaIcon icon={PhotoImagePlusIcon} size={size} strokeWidth={stroke(2, size)} />;
}
