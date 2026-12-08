import React from 'react';
import { formatCurrency } from '../pdvFormat';
import type { PdvStep } from './PdvStepNav';

type StepActionsBarProps = {
  step: PdvStep;
  cartCount: number;
  /** Etapa 3 mostra o restante; antes, o total. */
  amount: number;
  isAmountAlert: boolean;
  onBack: () => void;
  onNext: () => void;
};

const nextLabel = (step: PdvStep, cartCount: number): string =>
  step === 2 ? `Avançar para pagamento${cartCount > 0 ? ` (${cartCount})` : ''}` : 'Continuar';

const NextButton: React.FC<Pick<StepActionsBarProps, 'step' | 'cartCount' | 'onNext'>> = ({ step, cartCount, onNext }) => (
  <button
    type="button"
    onClick={onNext}
    aria-label={nextLabel(step, cartCount)}
    className="ios-button-primary shrink-0 whitespace-nowrap max-lg:px-4"
  >
    {step === 2 ? (
      <>
        <span className="lg:hidden">Pagamento</span>
        <span className="max-lg:hidden">Avançar para pagamento</span>
        {cartCount > 0 && <span className="tabular-nums">({cartCount})</span>}
      </>
    ) : 'Continuar'}
  </button>
);

/** No celular a barra fica presa acima da tab bar: avançar na zona do polegar. */
export const StepActionsBar: React.FC<StepActionsBarProps> = ({ step, cartCount, amount, isAmountAlert, onBack, onNext }) => (
  <div
    data-testid="pdv-step-actions"
    className="flex items-center justify-between gap-3 max-lg:sticky max-lg:z-20 max-lg:bottom-[calc(50px+env(safe-area-inset-bottom,0px)+0.5rem)] md:max-lg:bottom-3 max-lg:rounded-ios-lg max-lg:p-2 pdv-step-actions"
  >
    <button
      type="button"
      onClick={onBack}
      aria-label="Voltar etapa"
      className="ios-button-secondary shrink-0 whitespace-nowrap max-lg:px-3"
      disabled={step === 1}
    >
      <span className="lg:hidden">Voltar</span>
      <span className="max-lg:hidden">Voltar etapa</span>
    </button>
    <div className="lg:hidden min-w-0 flex-1 text-center leading-tight">
      <span className="block text-ios-caption app-text-muted">{step === 3 ? 'Restante' : 'Total'}</span>
      <span className={`block truncate text-ios-subhead font-bold tabular-nums ${isAmountAlert ? 'text-ios-red' : 'app-text-primary'}`}>
        R$ {formatCurrency(amount)}
      </span>
    </div>
    {step < 3 && <NextButton step={step} cartCount={cartCount} onNext={onNext} />}
  </div>
);
