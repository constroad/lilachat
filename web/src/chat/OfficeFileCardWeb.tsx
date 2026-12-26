import type { ReactNode } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { downloadUrlOf, formatBytes, officeExtensionOf, officeFamilyOf, readableFileName } from '@lilachat/shared';
import { saveOnClick } from '../media/downloadFile';

type FileMedia = { url: string; fileName?: string; mime?: string; sizeBytes?: number };

/** Any file of a message: its name, and a download that keeps it (José 17/11: a KML opened as text in another tab). */
export function FileLinkWeb({ media, testId }: { media: FileMedia; testId: string }) {
  return (
    <a data-testid={testId} href={downloadUrlOf(media.url, media.fileName)} download={readableFileName(media.fileName)} onClick={saveOnClick(media.url, readableFileName(media.fileName))} className="mb-1 flex items-center gap-2 underline-offset-2 hover:underline">
      <FileText size={18} /> <span className="truncate">{readableFileName(media.fileName)}</span> <Download size={16} className="shrink-0 opacity-70" />
    </a>
  );
}

/**
 * A Word, Excel or other office document (José 25/12: «no puedo abrirlo»): a card like the PDF's that opens the
 * chat's viewer, a download beside it, and under it whatever the chat adds (the «Convertir a PDF» chip).
 */
export function OfficeFileCardWeb({ media, testId, onOpen, footer }: { media: FileMedia; testId: string; onOpen: () => void; footer?: ReactNode }) {
  const name = readableFileName(media.fileName);
  const extension = officeExtensionOf(media) ?? '';
  const Icon = officeFamilyOf(extension) === 'sheet' ? FileSpreadsheet : FileText;
  const line = [extension.toUpperCase(), media.sizeBytes !== undefined ? formatBytes(media.sizeBytes) : null].filter(Boolean).join(' · ');
  return (
    <div className="-mx-1 mb-1 w-[calc(100%+0.5rem)] min-w-[220px] max-w-[300px]">
      <div className="flex items-center gap-1 rounded-lg bg-black/10 dark:bg-black/20">
        <button type="button" data-testid={`documento-${testId}`} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left">
          <Icon size={22} className="shrink-0 opacity-80" />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 break-all text-[14px] leading-[18px]">{name}</span>
            <span className="mt-0.5 block text-[12px] opacity-70">{line}</span>
          </span>
        </button>
        <a data-testid={`archivo-${testId}`} href={downloadUrlOf(media.url, media.fileName)} download={name} onClick={saveOnClick(media.url, name)} aria-label={`Descargar ${name}`} className="mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/10">
          <Download size={17} className="opacity-80" />
        </a>
      </div>
      {footer}
    </div>
  );
}
