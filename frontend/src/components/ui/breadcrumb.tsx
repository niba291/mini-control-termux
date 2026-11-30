interface BreadcrumbItem {
  name: string;
  path: string;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  onSelect: (path: string) => void;
}

export default function Breadcrumb({ items, onSelect }: BreadcrumbProps) {
  return (
    <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar text-sm">
      <button
        onClick={() => onSelect("/")}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors shrink-0"
      >
        <span className="text-[11px]">🏠</span>
        <span className="font-medium">Mi unidad</span>
      </button>

      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <div key={item.path} className="flex items-center gap-0.5 shrink-0">
            <span className="text-zinc-300 dark:text-zinc-600 text-xs">/</span>
            {isLast ? (
              <span className="px-2.5 py-1 text-zinc-800 dark:text-zinc-200 font-medium truncate max-w-60">
                {item.name}
              </span>
            ) : (
              <button
                onClick={() => onSelect(item.path)}
                className="px-2.5 py-1 rounded-full text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors truncate max-w-50"
              >
                {item.name}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
