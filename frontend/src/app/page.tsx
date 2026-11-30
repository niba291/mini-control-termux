import FileList from "@/components/widget/file-list";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 p-8 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-white">
          Archivos
        </h1>
        <p className="mt-1 text-zinc-500 dark:text-zinc-400 text-sm">
          Explora y gestiona los archivos del servidor remoto
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <FileList />
        </div>
        <div className="lg:col-span-4 hidden lg:block">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-sm">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white mb-3">
              Información
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Navega por los directorios del servidor. Haz clic en una carpeta
              para entrar en ella.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
