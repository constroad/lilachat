import { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfPageSize } from '@lilachat/shared';

/**
 * pdf.js (Apache-2.0, free) draws the web's PDFs since José 29/12: the browser's own viewer stopped at 300-500 %
 * and a CAD plan could not be read. It comes in its own chunk only when a PDF opens, with its worker from the same
 * origin (`worker-src 'self'`) and without `eval` (the CSP has no `unsafe-eval`).
 */
async function loadPdfJs() {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

async function openPdf(url: string): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfJs();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = new Uint8Array(await response.arrayBuffer());
  return pdfjs.getDocument({ data, isEvalSupported: false }).promise;
}

async function pageSizesOf(document: PDFDocumentProxy): Promise<PdfPageSize[]> {
  const indexes = Array.from({ length: document.numPages }, (_, index) => index + 1);
  const pages = await Promise.all(indexes.map((number) => document.getPage(number)));
  return pages.map((page) => {
    const viewport = page.getViewport({ scale: 1 });
    return { width: viewport.width, height: viewport.height };
  });
}

export type PdfJsDocument = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; document: PDFDocumentProxy; pages: PdfPageSize[] };

/** The PDF at `url` (a `blob:` already in memory) opened by pdf.js, with each page's size; freed on leaving. Null: not in hand yet. */
export function usePdfJsDocument(url: string | null): PdfJsDocument {
  const [state, setState] = useState<PdfJsDocument>({ status: 'loading' });
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    let opened: PDFDocumentProxy | null = null;
    setState({ status: 'loading' });
    void openPdf(url)
      .then(async (document) => {
        opened = document;
        const pages = await pageSizesOf(document);
        if (alive) setState({ status: 'ready', document, pages });
      })
      .catch((error: unknown) => {
        console.warn('[pdf] pdf.js could not open it, the browser shows it:', error instanceof Error ? error.message : error);
        if (alive) setState({ status: 'failed' });
      });
    return () => {
      alive = false;
      void opened?.destroy();
    };
  }, [url]);
  return state;
}
