"use client";

import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/buttons";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export default function ErrorState({
  message,
  onRetry,
  retryLabel = TEXT.common.retry,
  className,
}: ErrorStateProps) {
  return (
    <div className={cn("p-6 text-center text-danger", className)}>
      <p className="font-medium">{message}</p>
      {onRetry && (
        <Button
          variant="dangerGhost"
          size="xs"
          className="mt-3"
          onClick={onRetry}
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
