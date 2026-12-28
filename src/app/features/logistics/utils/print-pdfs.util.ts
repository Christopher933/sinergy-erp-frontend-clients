/** Resolución de impresión: 1 pt de PDF = 2 px (≈150 dpi), nítido sin llenar la memoria. */
const SCALE = 2;

/** Junta varios PDF en una sola impresión, en el orden recibido. */
export async function printPdfs(files: Blob[]): Promise<void> {
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('assets/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
  const images: string[] = [];
  for (const file of files) {
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      for (let number = 1; number <= doc.numPages; number++) {
        const page = await doc.getPage(number);
        const viewport = page.getViewport({ scale: SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('No se pudo preparar la hoja');
        // «print» no usa requestAnimationFrame: avanza aunque la pestaña quede atrás.
        await page.render({ canvasContext: context, viewport, intent: 'print' }).promise;
        images.push(canvas.toDataURL('image/jpeg', 0.92));
        canvas.width = 0;
      }
    } finally {
      void doc.destroy();
    }
  }
  await printImages(images);
}

/** Una hoja carta por imagen, desde un marco oculto (no abre ventanas). */
async function printImages(images: string[]): Promise<void> {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const target = frame.contentDocument!;
  target.open();
  target.write(`<!doctype html><title>Documentos del viaje</title><style>
    @page{size:letter;margin:0}html,body{margin:0}
    img{display:block;width:100vw;height:99.8vh;object-fit:contain;break-after:page}img:last-child{break-after:auto}
  </style>${images.map((src) => `<img src="${src}">`).join('')}`);
  target.close();
  await Promise.all(Array.from(target.images).map((image) => image.decode().catch(() => undefined)));
  frame.contentWindow?.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
}
