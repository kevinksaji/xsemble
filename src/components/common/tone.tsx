import type { ComponentProps } from "react";

import { Badge } from "@/components/ui/badge";
import type { StatusTone } from "@/lib/domain/review";
import { cn } from "@/lib/utils";

/** The app's semantic colours. Colours come from theme tokens, never raw palette classes. */
export type Tone = StatusTone;

/** Text colour only. */
export const TONE_TEXT_CLASSES: Record<Tone, string> = {
  neutral: "text-muted-foreground",
  info: "text-info",
  warning: "text-warning",
  success: "text-success",
  danger: "text-destructive",
};

/** A tinted callout surface (border and background), for Alerts. */
export const TONE_SURFACE_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted/40",
  info: "border-info/40 bg-info/5",
  warning: "border-warning/40 bg-warning/5",
  success: "border-success/40 bg-success/5",
  danger: "border-destructive/40 bg-destructive/5",
};

const TONE_BADGE_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  info: "bg-info/10 text-info",
  warning: "bg-warning/15 text-warning",
  success: "bg-success/12 text-success",
  danger: "bg-destructive/10 text-destructive",
};

/** A shadcn Badge tinted with a tone: statuses, account states. */
export function ToneBadge({
  tone,
  className,
  ...props
}: { tone: Tone } & Omit<ComponentProps<typeof Badge>, "variant">) {
  return (
    <Badge
      variant="secondary"
      className={cn(TONE_BADGE_CLASSES[tone], className)}
      {...props}
    />
  );
}
