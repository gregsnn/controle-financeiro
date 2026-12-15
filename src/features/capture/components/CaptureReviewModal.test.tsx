import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CaptureReviewModal } from './CaptureReviewModal';
import type { CaptureExecutorActions } from '../engine/executor';
import { parseCaptureInput } from '../engine/parser';
import { captureTestContext } from '../engine/captureFixtures';

function actions(): CaptureExecutorActions {
  return {
    addVariableExpense: vi.fn(),
    addFixedExpense: vi.fn(),
    addInstallment: vi.fn(),
    addRevenue: vi.fn(),
    setMonthCardBill: vi.fn(),
    setCardBillPaid: vi.fn(),
    setFixedExpensePaid: vi.fn(),
    setInstallmentPaid: vi.fn(),
    setRevenueReceived: vi.fn(),
  };
}

describe('CaptureReviewModal', () => {
  it('allows an ambiguous capture to be corrected and saved', async () => {
    const executorActions = actions();
    const draft = parseCaptureInput('cartao 200', captureTestContext).draft;
    const onSaved = vi.fn();

    render(
      <CaptureReviewModal
        draft={draft}
        captureContext={captureTestContext}
        executorActions={executorActions}
        onClose={vi.fn()}
        onSaved={onSaved}
        onSavedAndAddAnother={vi.fn()}
      />
    );

    expect(screen.queryByText('Campos obrigatórios: intent')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Tipo'), {
      target: { value: 'variableExpense' },
    });
    fireEvent.change(screen.getByLabelText(/^Descrição/), {
      target: { value: 'Mercado' },
    });
    // "Cartão" sem dizer qual: pede o cartão antes de salvar.
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(executorActions.addVariableExpense).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('cartão');
    fireEvent.change(screen.getByLabelText(/^Cartão/), { target: { value: 'nubank' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(executorActions.addVariableExpense).toHaveBeenCalledTimes(1));
    expect(executorActions.addVariableExpense).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Mercado',
        amount: 200,
        monthKey: '2026-05',
        card: 'nubank',
      })
    );
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('allows a pending payment capture to receive the missing card target', async () => {
    const executorActions = actions();
    const draft = parseCaptureInput('paguei luz', captureTestContext).draft;

    render(
      <CaptureReviewModal
        draft={draft}
        captureContext={captureTestContext}
        executorActions={executorActions}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onSavedAndAddAnother={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText(/^Qual conta você pagou/), {
      target: { value: 'cardBill:nubank' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(executorActions.setCardBillPaid).toHaveBeenCalledWith('nubank', true)
    );
  });

  it('keeps the review flow open for another entry when requested', async () => {
    const executorActions = actions();
    const draft = parseCaptureInput('mercado 50', captureTestContext).draft;
    const onSavedAndAddAnother = vi.fn();

    render(
      <CaptureReviewModal
        draft={draft}
        captureContext={captureTestContext}
        executorActions={executorActions}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onSavedAndAddAnother={onSavedAndAddAnother}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Salvar e anotar outro' }));

    await waitFor(() => expect(executorActions.addVariableExpense).toHaveBeenCalledTimes(1));
    expect(onSavedAndAddAnother).toHaveBeenCalledTimes(1);
  });

  it('closes review with Escape', () => {
    const draft = parseCaptureInput('cartao 200', captureTestContext).draft;
    const onClose = vi.fn();

    render(
      <CaptureReviewModal
        draft={draft}
        captureContext={captureTestContext}
        executorActions={actions()}
        onClose={onClose}
        onSaved={vi.fn()}
        onSavedAndAddAnother={vi.fn()}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ao salvar sem valor: alerta único, aria-invalid, describedby e foco no primeiro campo inválido', () => {
    const executorActions = actions();
    const draft = parseCaptureInput('cartao 200', captureTestContext).draft;
    render(
      <CaptureReviewModal
        draft={draft}
        captureContext={captureTestContext}
        executorActions={executorActions}
        onClose={vi.fn()}
        onSaved={vi.fn()}
        onSavedAndAddAnother={vi.fn()}
      />
    );
    fireEvent.change(screen.getByLabelText('Tipo'), { target: { value: 'variableExpense' } });
    fireEvent.change(screen.getByLabelText(/^Valor/), { target: { value: '' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Falta preencher: valor, descrição, cartão.');
    expect(screen.getAllByText(/Falta preencher/)).toHaveLength(1);
    const description = screen.getByLabelText(/^Descrição/);
    const amount = screen.getByLabelText(/^Valor/);
    expect(amount).toHaveAttribute('aria-invalid', 'true');
    expect(amount).toHaveAttribute('aria-describedby', alert.id);
    expect(description).toHaveAttribute('aria-invalid', 'true');
    expect(amount).toHaveAttribute('aria-required', 'true');
    expect(amount).toHaveFocus();
    expect(screen.getByLabelText(/^Valor \(obrigatório\)/)).toBeInTheDocument();
    expect(screen.getByLabelText('Dia')).not.toHaveAttribute('aria-required');
    expect(executorActions.addVariableExpense).not.toHaveBeenCalled();
  });
});
