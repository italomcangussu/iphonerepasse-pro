import React from 'react';
import { LayoutGroup, m } from 'framer-motion';
import { iosSnappySpring } from '../../../components/motion/transitions';

export type PdvStep = 1 | 2 | 3;

type PdvStepNavProps = {
  step: PdvStep;
  onGoToStep: (step: PdvStep) => void;
};

const STEPS: Array<{ id: PdvStep; title: string }> = [
  { id: 1, title: 'Cliente' },
  { id: 2, title: 'Produtos' },
  { id: 3, title: 'Pagamento' }
];

const stepButtonTone = (isCurrent: boolean, isCompleted: boolean): string => {
  if (isCurrent) return 'text-white border-brand-500';
  if (isCompleted) return 'bg-green-50 dark:bg-green-900/15 text-green-700 dark:text-green-300 border-green-200 dark:border-green-900/40';
  return 'bg-(--ds-color-surface) app-text-secondary app-border';
};

/** As três etapas do PDV; a pílula ativa desliza entre elas. */
export const PdvStepNav: React.FC<PdvStepNavProps> = ({ step, onGoToStep }) => (
  <div className="pdv-step-card ios-card p-2 md:p-4">
    <LayoutGroup id="pdv-step-nav">
      <div className="grid grid-cols-3 gap-2">
        {STEPS.map((item) => {
          const isCurrent = step === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onGoToStep(item.id)}
              className={`relative flex min-h-[44px] md:min-h-[2.875rem] items-center justify-center px-2 py-2 rounded-ios-lg text-center text-ios-caption md:text-sm font-semibold border transition-colors overflow-hidden ${stepButtonTone(isCurrent, step > item.id)}`}
            >
              {isCurrent && (
                <m.span
                  layoutId="pdv-active-step-pill"
                  aria-hidden="true"
                  className="absolute inset-0 bg-brand-500 shadow-ios26-md"
                  transition={iosSnappySpring}
                />
              )}
              <span className="relative z-10">{item.id}. {item.title}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  </div>
);
