import type React from "react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import { Image as ImageIcon, Paperclip } from "lucide-react";
import type { AttachmentPickerMode } from "../conversationMediaBatch";

type AttachSheetProps = {
  isMobileViewport: boolean;
  isOpen: boolean;
  onClose: () => void;
  onPick: (mode: AttachmentPickerMode) => void;
};

/**
 * Mobile attach action sheet — single entry point for the composer "+"
 * (Foto/Vídeo · Arquivo). Portaled to <body> for the same reason as the
 * lead-options sheet (the backdrop-filtered composer would otherwise be the
 * fixed containing block). Escape closes it.
 */
const AttachSheet: React.FC<AttachSheetProps> = ({ isMobileViewport, isOpen, onClose, onPick }) => {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleAttachSheetKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("keydown", handleAttachSheetKeyDown);
    return () => document.removeEventListener("keydown", handleAttachSheetKeyDown);
  }, [onClose, isOpen]);

  if (!isMobileViewport) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          <m.button
            type="button"
            className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[1px] lg:hidden"
            aria-label="Fechar"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Anexar"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg rounded-t-2xl border border-slate-200 bg-white px-4 pt-3 shadow-2xl dark:border-slate-800 dark:bg-slate-950 lg:hidden"
            style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 28, opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-xl bg-slate-50 px-4 py-3.5 text-left font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => { onClose(); onPick("media-batch"); }}
              >
                <ImageIcon size={18} className="text-brand-600 dark:text-brand-400" /> Foto / Vídeo
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-3 rounded-xl bg-slate-50 px-4 py-3.5 text-left font-medium text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                onClick={() => { onClose(); onPick("single"); }}
              >
                <Paperclip size={18} className="text-brand-600 dark:text-brand-400" /> Arquivo
              </button>
              <button
                type="button"
                className="mt-1 flex w-full items-center justify-center rounded-xl px-4 py-3.5 text-center font-semibold text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-900"
                onClick={onClose}
              >
                Cancelar
              </button>
            </div>
          </m.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default AttachSheet;
