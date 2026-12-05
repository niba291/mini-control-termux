"use client";

import { ReactNode } from "react";
import { cn } from "@/utils/cn";
import Button from "@/components/ui/buttons/button";

export interface SegmentedControlOption<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedControlOption<T>[];
  ariaLabel?: string;
  className?: string;
}

export default function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "flex items-center rounded-md border border-border-control p-0.5",
        className
      )}
    >
      {options.map((option) => {
        const active = value === option.value;

        return (
          <Button
            key={option.value}
            bare
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded text-base",
              active
                ? "bg-surface-active text-foreground"
                : "text-muted hover:bg-surface-hover"
            )}
            onClick={() => onChange(option.value)}
            aria-label={option.label}
            title={option.label}
            aria-pressed={active}
          >
            {option.icon}
          </Button>
        );
      })}
    </div>
  );
}
