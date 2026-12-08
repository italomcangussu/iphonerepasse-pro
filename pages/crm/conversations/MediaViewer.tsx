import type React from "react";
import { useEffect } from "react";
import { FileText, X } from "lucide-react";

export type MediaViewerState = { url: string; type: "image" | "video" | "audio" | "document"; fileName: string } | null;

const isPdfDocument = (state: NonNullable<MediaViewerState>) =>
  state.type === "document" && (
    state.fileName.toLowerCase().endsWith(".pdf") ||
    state.url.split("?")[0].toLowerCase().endsWith(".pdf")
  );

const MediaViewer: React.FC<{ state: MediaViewerState; onClose: () => void }> = ({ state, onClose }) => {
  useEffect(() => {
    if (!state) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, state]);

  if (!state) return null;
  return (
    <div className="fixed inset-0 z-80 flex items-center justify-center bg-black/80 p-4 overflow-x-hidden" role="dialog" aria-modal="true">
      <button type="button" className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-ios-lg bg-white/10 text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white" onClick={onClose} aria-label="Fechar mídia" autoFocus>
        <X size={18} />
      </button>
      {state.type === "image" ? (
        <img src={state.url} alt={state.fileName} className="max-h-[86vh] max-w-[92vw] rounded-ios-lg object-contain" />
      ) : state.type === "video" ? (
        <video src={state.url} className="max-h-[86vh] max-w-[92vw] rounded-ios-lg" controls autoPlay />
      ) : state.type === "audio" ? (
        <div className="w-full max-w-xl rounded-ios-2xl bg-white p-4 text-slate-900 shadow-ios26-lg dark:bg-slate-950 dark:text-slate-100">
          <p className="mb-3 truncate text-sm font-semibold">{state.fileName}</p>
          <audio src={state.url} controls className="w-full" autoPlay />
          <a className="crm-btn crm-btn-secondary mt-3 inline-flex" href={state.url} download>Baixar</a>
        </div>
      ) : isPdfDocument(state) ? (
        <div className="flex h-[86vh] w-full max-w-5xl flex-col overflow-hidden rounded-ios-2xl bg-white text-slate-900 shadow-ios26-lg dark:bg-slate-950 dark:text-slate-100">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-2">
              <FileText size={18} className="shrink-0 text-brand-600" />
              <p className="truncate text-sm font-semibold">{state.fileName}</p>
            </div>
            <a className="crm-btn crm-btn-secondary shrink-0 text-xs" href={state.url} download>
              Baixar
            </a>
          </div>
          <iframe src={state.url} title={state.fileName} className="min-h-0 flex-1 bg-slate-100" />
        </div>
      ) : (
        <div className="w-full max-w-xl rounded-ios-2xl bg-white p-5 text-center text-slate-900 shadow-ios26-lg dark:bg-slate-950 dark:text-slate-100">
          <FileText size={38} className="mx-auto mb-3 text-brand-600" />
          <p className="mb-1 truncate text-sm font-semibold">{state.fileName}</p>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">Prévia indisponível para este formato.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <a className="crm-btn crm-btn-secondary inline-flex" href={state.url} download>Baixar</a>
            <a className="crm-btn crm-btn-primary inline-flex" href={state.url} target="_blank" rel="noreferrer">Abrir em nova aba</a>
          </div>
        </div>
      )}
    </div>
  );
};

export default MediaViewer;
