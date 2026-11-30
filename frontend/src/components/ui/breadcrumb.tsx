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
    <div className="flex items-center gap-1 overflow-x-auto pb-2 px-4 no-scrollbar">
      <button
        onClick={() => onSelect("/")}
        className="flex items-center gap-1 text-xs text-zinc-400 hover:text-blue-600 dark:hover:text-blue-400"
      >
        <span className="text-[10px]">🏠</span>
      </button>

      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <div key={item.path} className="flex items-center gap-1">
            {!isLast && (
              <button
                onClick={() => onSelect(item.path)}
                className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline"
              >
                {item.name}
              </button>
            )}
            {isLast && (
              <span className="text-xs text-zinc-500 dark:text-zinc-500 truncate max-w-75">
                {item.name}
              </span>
            )}
            {!isLast && <span className="text-xs text-zinc-400">/</span>}
          </div>
        );
      })}
    </div>
  );
}
