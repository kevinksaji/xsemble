import { type Tone, TONE_TEXT_CLASSES } from "@/components/common/tone";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** shadcn dashboard-01 "section cards" pattern: description, big value, footer hint. */
export function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number | string;
  /** Always shown, so every card in a row has the same shape. */
  hint: string;
  tone?: Tone;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle
          className={cn(
            "text-2xl font-semibold tabular-nums",
            tone && TONE_TEXT_CLASSES[tone],
          )}
        >
          {value}
        </CardTitle>
      </CardHeader>
      <CardFooter className="text-xs text-muted-foreground">{hint}</CardFooter>
    </Card>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
  );
}
