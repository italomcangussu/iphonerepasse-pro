import type React from "react";
import { m } from "framer-motion";
import { Bot } from "lucide-react";

/** Painel da direita quando nenhuma conversa está aberta. */
const ThreadEmptyState: React.FC = () => (
  <div className="flex flex-1 flex-col items-center justify-center p-12 text-center">
    <m.div
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.8, ease: "circOut" }}
      className="relative mb-8"
    >
      <div className="absolute inset-0 -m-8 scale-150 rounded-full bg-brand-500/5 blur-3xl dark:bg-brand-500/10" />
      <div className="relative flex h-24 w-24 items-center justify-center rounded-[32px] border border-brand-200/30 bg-white pl-shadow-float dark:border-brand-500/20 dark:bg-slate-900">
        <Bot size={42} className="text-brand-600 dark:text-brand-400" />
      </div>
      <m.div
        animate={{ y: [0, -4, 0] }}
        transition={{ repeat: Infinity, duration: 4, ease: "easeInOut" }}
        className="absolute -right-4 -top-4 flex h-10 w-10 items-center justify-center rounded-full border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
      </m.div>
    </m.div>
    <div className="max-w-[280px] space-y-2">
      <h3 className="text-xl font-black tracking-tight text-slate-950 dark:text-white">Inbox CRM</h3>
      <p className="text-sm font-medium leading-relaxed text-slate-500 dark:text-slate-400">Selecione uma conversa à esquerda para iniciar o atendimento.</p>
    </div>
    <div className="mt-8 flex gap-3">
      <div className="h-1 w-8 rounded-full bg-brand-600" />
      <div className="h-1 w-2 rounded-full bg-slate-200 dark:bg-slate-800" />
      <div className="h-1 w-2 rounded-full bg-slate-200 dark:bg-slate-800" />
    </div>
  </div>
);

export default ThreadEmptyState;
