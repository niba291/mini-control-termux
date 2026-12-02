const THUMBNAIL_WIDTH = 320;

const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

async function renderFirstPage(url: string) {
  const { pdfjs } = await import("@/utils/pdf");
  const loadingTask = pdfjs.getDocument({ url });

  try {
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const pixelRatio = Math.min(2, window.devicePixelRatio || 1);
    const scale = (THUMBNAIL_WIDTH * pixelRatio) / baseViewport.width;
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));

    await page.render({ canvas, viewport }).promise;

    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    await loadingTask.destroy();
  }
}

export function getPdfThumbnail(url: string): Promise<string | null> {
  const cached = cache.get(url);
  if (cached) return Promise.resolve(cached);

  const inFlight = pending.get(url);
  if (inFlight) return inFlight;

  const task = renderFirstPage(url)
    .then((thumbnail) => {
      cache.set(url, thumbnail);
      return thumbnail;
    })
    .catch(() => null)
    .finally(() => {
      pending.delete(url);
    });

  pending.set(url, task);
  return task;
}
