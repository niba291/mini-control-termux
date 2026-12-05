"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Page } from "react-pdf";
import { TEXT } from "@/config/texts";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/buttons";

const THUMBNAIL_WIDTH = 64;
const VISIBILITY_MARGIN = "160px";

type VisibilityCallback = (visible: boolean) => void;

function useSharedObserver() {
  const observerRef = useRef<IntersectionObserver | null>(null);
  const callbacksRef = useRef(new Map<Element, VisibilityCallback>());

  const register = useCallback(
    (node: Element, onVisibilityChange: VisibilityCallback) => {
      if (!observerRef.current) {
        observerRef.current = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              callbacksRef.current.get(entry.target)?.(entry.isIntersecting);
            }
          },
          { rootMargin: VISIBILITY_MARGIN }
        );
      }

      callbacksRef.current.set(node, onVisibilityChange);
      observerRef.current.observe(node);

      return () => {
        callbacksRef.current.delete(node);
        observerRef.current?.unobserve(node);
      };
    },
    []
  );

  useEffect(
    () => () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      callbacksRef.current.clear();
    },
    []
  );

  return register;
}

interface PdfThumbnailProps {
  pageNumber: number;
  active: boolean;
  onSelect: (page: number) => void;
  register: ReturnType<typeof useSharedObserver>;
}

const PdfThumbnail = memo(function PdfThumbnail({
  pageNumber,
  active,
  onSelect,
  register,
}: PdfThumbnailProps) {
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    return register(node, setVisible);
  }, [register]);

  return (
    <Button
      ref={ref}
      theme="terminal"
      variant="ghost"
      size="none"
      active={active}
      data-page={pageNumber}
      onClick={() => onSelect(pageNumber)}
      aria-label={`${TEXT.media.pdfPage} ${pageNumber}`}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex w-24 shrink-0 flex-col items-center gap-1 rounded border p-1 md:w-full",
        active ? "border-white" : "border-white/10 hover:border-white/40"
      )}
    >
      <div className="flex h-24 w-full items-center justify-center overflow-hidden">
        {visible ? (
          <Page
            pageNumber={pageNumber}
            width={THUMBNAIL_WIDTH}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            loading={null}
            suspense={false}
            canvasBackground="#ffffff"
          />
        ) : null}
      </div>
      <span
        className={cn(
          "font-mono text-[10px]",
          active ? "text-white" : "text-white/70"
        )}
      >
        {pageNumber}
      </span>
    </Button>
  );
});

interface PdfThumbnailListProps {
  pageCount: number;
  currentPage: number;
  onSelect: (page: number) => void;
}

export default function PdfThumbnailList({
  pageCount,
  currentPage,
  onSelect,
}: PdfThumbnailListProps) {
  const register = useSharedObserver();
  const listRef = useRef<HTMLDivElement>(null);
  const pageNumbers = useMemo(
    () => Array.from({ length: pageCount }, (_, index) => index + 1),
    [pageCount]
  );

  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(
      `[data-page="${currentPage}"]`
    );
    if (!list || !item) return;

    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();

    if (list.scrollHeight > list.clientHeight + 1) {
      if (itemRect.top < listRect.top) {
        list.scrollTop += itemRect.top - listRect.top;
      } else if (itemRect.bottom > listRect.bottom) {
        list.scrollTop += itemRect.bottom - listRect.bottom;
      }
    }

    if (list.scrollWidth > list.clientWidth + 1) {
      if (itemRect.left < listRect.left) {
        list.scrollLeft += itemRect.left - listRect.left;
      } else if (itemRect.right > listRect.right) {
        list.scrollLeft += itemRect.right - listRect.right;
      }
    }
  }, [currentPage, pageCount]);

  return (
    <div
      ref={listRef}
      aria-label={TEXT.media.pdfThumbnails}
      role="group"
      className="order-2 flex h-28 w-full shrink-0 flex-row gap-2 overflow-auto border-t border-white/10 bg-black/40 p-2 md:order-1 md:h-auto md:w-28 md:flex-col md:border-r md:border-t-0"
    >
      {pageNumbers.map((pageNumber) => (
        <PdfThumbnail
          key={pageNumber}
          pageNumber={pageNumber}
          active={pageNumber === currentPage}
          onSelect={onSelect}
          register={register}
        />
      ))}
    </div>
  );
}
