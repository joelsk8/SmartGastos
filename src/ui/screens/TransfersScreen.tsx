import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { replacePath, ROUTES } from '../../app/router';
import { useFormSave } from '../../app/useFormSave';
import { useLookups } from '../../app/useLookups';
import { formatShortDate } from '../../domain/dates';
import { formatCOP } from '../../domain/money';
import type { Transfer, TransferInput } from '../../domain/types';
import { LIMITS } from '../../domain/validation';
import { useCatalogActions } from '../catalog/useCatalogActions';
import { AmountField } from '../components/AmountField';
import { EmptyState } from '../components/Feedback';
import { SelectField, TextField } from '../components/Fields';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { useAssetAccounts } from '../money/useAssetAccounts';

export function TransfersScreen({ params }: { params: URLSearchParams }) {
  const { data } = useApp();
  const lookups = useLookups();
  const [editing, setEditing] = useState<Transfer | 'new' | null>(params.has('nuevo') ? 'new' : null);
  const name = (id: string) => lookups.account(id)?.name ?? 'Cuenta eliminada';

  const close = () => {
    setEditing(null);
    if (params.has('nuevo')) replacePath(ROUTES.transfers);
  };

  return (
    <div className="screen">
      <ScreenHeader
        title="Transferencias"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Nueva
          </button>
        }
      />
      <p className="screen-intro">
        Dinero que mueves entre tus propias cuentas. No cuenta como ingreso ni como gasto. Para pagar una tarjeta usa{' '}
        <a href={`#${ROUTES.cards}`} className="link">
          Tarjetas y deudas
        </a>
        .
      </p>

      {data.transfers.length === 0 ? (
        <Card>
          <EmptyState icon="transfer" title="Aún no tienes transferencias">
            <button type="button" className="button button-primary" onClick={() => setEditing('new')}>
              Registrar transferencia
            </button>
          </EmptyState>
        </Card>
      ) : (
        <Card title="Historial">
          <ul className="expense-list">
            {data.transfers.map((t) => (
              <li key={t.id}>
                <button type="button" className="expense-row" onClick={() => setEditing(t)}>
                  <span className="sr-only">Editar transferencia </span>
                  <span className="disc" aria-hidden="true">
                    <Icon name="transfer" />
                  </span>
                  <span className="expense-main">
                    <span className="expense-desc transfer-route">
                      {name(t.fromAccountId)} → {name(t.toAccountId)}
                    </span>
                    <span className="expense-detail">{t.note || 'Entre tus cuentas'}</span>
                  </span>
                  <span className="expense-side">
                    <span className="expense-amount">{formatCOP(t.amount)}</span>
                    <span className="expense-time">{formatShortDate(t.date)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {editing && <TransferSheet key={editing === 'new' ? 'new' : editing.id} transfer={editing === 'new' ? null : editing} onClose={close} />}
    </div>
  );
}

function TransferSheet({ transfer, onClose }: { transfer: Transfer | null; onClose(): void }) {
  const { repos, today, confirm } = useApp();
  const from = useAssetAccounts(transfer?.fromAccountId);
  const to = useAssetAccounts(transfer?.toAccountId);
  const { run } = useCatalogActions();
  const { errors, clearError, saving, save } = useFormSave(onClose);
  const [amount, setAmount] = useState<number | null>(transfer?.amount ?? null);
  const [form, setForm] = useState<Omit<TransferInput, 'amount'>>(() => ({
    fromAccountId: transfer?.fromAccountId ?? from.defaultId,
    toAccountId: transfer?.toAccountId ?? '',
    date: transfer?.date ?? today,
    note: transfer?.note ?? '',
  }));
  const set = (patch: Partial<TransferInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    Object.keys(patch).forEach(clearError);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = { ...form, amount: amount ?? 0 };
    void save(
      () => (transfer ? repos.transfers.update(transfer.id, input) : repos.transfers.create(input)),
      transfer ? 'Transferencia actualizada' : 'Transferencia guardada',
    );
  };

  const remove = async () => {
    if (!transfer) return;
    const ok = await confirm({
      title: 'Eliminar transferencia',
      message: `Los ${formatCOP(transfer.amount)} volverán a la cuenta de origen.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok && (await run(() => repos.transfers.remove(transfer.id), 'Transferencia eliminada'))) onClose();
  };

  return (
    <Sheet
      title={transfer ? 'Editar transferencia' : 'Nueva transferencia'}
      onClose={onClose}
      footer={
        <>
          {transfer && (
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar transferencia" onClick={() => void remove()}>
              <Icon name="trash" />
            </button>
          )}
          <button type="submit" form="transfer-form" className="button button-primary button-grow" disabled={saving}>
            Guardar
          </button>
        </>
      }
    >
      <form id="transfer-form" className="form" onSubmit={submit} noValidate>
        <AmountField label="Valor" value={amount} onChange={(v) => { setAmount(v); clearError('amount'); }} error={errors.amount} />
        <SelectField
          label="Cuenta de origen"
          name="fromAccountId"
          value={form.fromAccountId}
          options={from.options}
          onChange={(id) => set({ fromAccountId: id, ...(id === form.toAccountId && { toAccountId: '' }) })}
          error={errors.fromAccountId}
          hint={from.balanceOf(form.fromAccountId) === null ? 'Esta cuenta no tiene saldo indicado: no se verá el descuento hasta que lo indiques en Cuentas.' : undefined}
        />
        <SelectField
          label="Cuenta de destino"
          name="toAccountId"
          value={form.toAccountId}
          empty="Elige una cuenta"
          options={to.options.filter((o) => o.id !== form.fromAccountId)}
          onChange={(toAccountId) => set({ toAccountId })}
          error={errors.toAccountId}
        />
        <TextField label="Fecha" name="date" type="date" value={form.date} onChange={(date) => set({ date })} error={errors.date} />
        <TextField label="Nota (opcional)" name="note" value={form.note} maxLength={LIMITS.descriptionMax} placeholder="Ej: Ahorro del mes" onChange={(note) => set({ note })} error={errors.note} />
      </form>
    </Sheet>
  );
}
