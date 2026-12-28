import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { replacePath, ROUTES } from '../../app/router';
import { usePosition } from '../../app/useAnalysis';
import { useFormSave } from '../../app/useFormSave';
import { useLookups } from '../../app/useLookups';
import { formatShortDate } from '../../domain/dates';
import { RECEIVABLE_STATE_LABELS, type ReceivableStatus } from '../../domain/ledger';
import { formatCOP } from '../../domain/money';
import type { ReceivableInput } from '../../domain/types';
import { LIMITS } from '../../domain/validation';
import { useCatalogActions } from '../catalog/useCatalogActions';
import { AmountField } from '../components/AmountField';
import { BigNumber } from '../components/BigNumber';
import { EmptyState } from '../components/Feedback';
import { SelectField, TextField } from '../components/Fields';
import { Icon } from '../components/Icon';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { HistoryList } from '../money/HistoryList';
import { useAssetAccounts } from '../money/useAssetAccounts';

type Open = { id: string; view: 'edit' | 'collect' } | 'new' | null;

export function ReceivablesScreen({ params }: { params: URLSearchParams }) {
  const { receivables, receivable: total } = usePosition();
  const [open, setOpen] = useState<Open>(params.has('nuevo') ? 'new' : null);
  const pending = receivables.filter((r) => r.state !== 'collected');
  const collected = receivables.filter((r) => r.state === 'collected');
  const current = open && open !== 'new' ? receivables.find((r) => r.receivable.id === open.id) : undefined;

  const close = () => {
    setOpen(null);
    if (params.has('nuevo')) replacePath(ROUTES.receivables);
  };
  const list = (items: ReceivableStatus[]) => (
    <ul className="expense-list">
      {items.map((s) => (
        <ReceivableItem key={s.receivable.id} status={s} onOpen={(view) => setOpen({ id: s.receivable.id, view })} />
      ))}
    </ul>
  );

  return (
    <div className="screen">
      <ScreenHeader
        title="Por cobrar"
        back={ROUTES.more}
        action={
          <button type="button" className="button button-primary button-small" onClick={() => setOpen('new')}>
            <Icon name="plus" size={18} /> Nuevo
          </button>
        }
      />
      <p className="screen-intro">Dinero que te deben. No cuenta como disponible hasta que registres el cobro, y nunca como gasto.</p>

      {receivables.length === 0 ? (
        <Card>
          <EmptyState icon="handCoins" title="Nadie te debe dinero">
            <button type="button" className="button button-primary" onClick={() => setOpen('new')}>
              Registrar por cobrar
            </button>
          </EmptyState>
        </Card>
      ) : (
        <>
          <section className="hero hero-contrast" aria-label="Total por cobrar">
            <span className="hero-label">Te deben</span>
            <BigNumber value={formatCOP(total)} testId="total-receivable" />
            <span className="hero-compare">
              {pending.length} {pending.length === 1 ? 'pendiente' : 'pendientes'}
            </span>
          </section>
          {pending.length > 0 && <Card title="Pendientes">{list(pending)}</Card>}
          {collected.length > 0 && <Card title="Cobrados">{list(collected)}</Card>}
        </>
      )}
      {open === 'new' && <ReceivableSheet status={null} onClose={close} />}
      {current && open !== 'new' && open?.view === 'edit' && <ReceivableSheet key={current.receivable.id} status={current} onClose={close} />}
      {current && open !== 'new' && open?.view === 'collect' && <CollectSheet status={current} onClose={close} />}
    </div>
  );
}

function ReceivableItem({ status, onOpen }: { status: ReceivableStatus; onOpen(view: 'edit' | 'collect'): void }) {
  const { receivable: r, pending, state } = status;
  return (
    <li className="recurring-item">
      <button type="button" className="expense-row" onClick={() => onOpen('edit')}>
        <span className="sr-only">Ver </span>
        <span className="disc" aria-hidden="true">
          <Icon name="handCoins" />
        </span>
        <span className="expense-main">
          <span className="expense-desc">{r.person}</span>
          <span className="expense-detail">{r.concept}</span>
        </span>
        <span className="expense-side">
          <span className="expense-amount">{formatCOP(state === 'collected' ? r.amount : pending)}</span>
          <span className="expense-time">{state === 'partial' ? `de ${formatCOP(r.amount)}` : `${RECEIVABLE_STATE_LABELS[state]} · ${formatShortDate(r.date)}`}</span>
        </span>
      </button>
      {pending > 0 && (
        <div className="recurring-actions single">
          <button type="button" className="button button-primary button-small" onClick={() => onOpen('collect')}>
            Registrar cobro<span className="sr-only"> de {r.person}</span>
          </button>
        </div>
      )}
    </li>
  );
}

function ReceivableSheet({ status, onClose }: { status: ReceivableStatus | null; onClose(): void }) {
  const { repos, today, confirm } = useApp();
  const lookups = useLookups();
  const editing = status?.receivable ?? null;
  const expected = useAssetAccounts(editing?.accountId);
  const source = useAssetAccounts(editing?.sourceAccountId);
  const { run } = useCatalogActions();
  const { errors, clearError, saving, save } = useFormSave(onClose);
  const [amount, setAmount] = useState<number | null>(editing?.amount ?? null);
  const [form, setForm] = useState<Omit<ReceivableInput, 'amount'>>(() => ({
    person: editing?.person ?? '',
    concept: editing?.concept ?? '',
    date: editing?.date ?? today,
    accountId: editing ? editing.accountId : expected.defaultId || null,
    sourceAccountId: editing?.sourceAccountId ?? null,
  }));
  const set = (patch: Partial<ReceivableInput>) => {
    setForm((f) => ({ ...f, ...patch }));
    Object.keys(patch).forEach(clearError);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const input = { ...form, amount: amount ?? 0 };
    void save(() => (editing ? repos.receivables.update(editing.id, input) : repos.receivables.create(input)), editing ? 'Cambios guardados' : 'Por cobrar guardado');
  };

  const remove = async () => {
    if (!editing || !status) return;
    const ok = await confirm({
      title: 'Eliminar por cobrar',
      message: `¿Eliminar lo que te debe ${editing.person}?${status.collections.length ? ' También se eliminarán sus cobros y el saldo de las cuentas cambiará.' : ''}`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok && (await run(() => repos.receivables.remove(editing.id), 'Por cobrar eliminado'))) onClose();
  };

  const removeCollection = async (id: string, value: number) => {
    const ok = await confirm({
      title: 'Eliminar cobro',
      message: `${formatCOP(value)} volverán a quedar pendientes y saldrán de la cuenta donde los recibiste.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok) await run(() => repos.receivables.removeCollection(id), 'Cobro eliminado');
  };

  return (
    <Sheet
      title={editing ? 'Editar por cobrar' : 'Nuevo por cobrar'}
      onClose={onClose}
      footer={
        <>
          {editing && (
            <button type="button" className="icon-button danger bordered" aria-label="Eliminar por cobrar" onClick={() => void remove()}>
              <Icon name="trash" />
            </button>
          )}
          <button type="submit" form="receivable-form" className="button button-primary button-grow" disabled={saving}>
            Guardar
          </button>
        </>
      }
    >
      <form id="receivable-form" className="form" onSubmit={submit} noValidate>
        <AmountField label="Valor" value={amount} onChange={(v) => { setAmount(v); clearError('amount'); }} error={errors.amount} />
        <TextField label="Persona" name="person" value={form.person} maxLength={LIMITS.nameMax} placeholder="¿Quién te debe?" onChange={(person) => set({ person })} error={errors.person} />
        <TextField label="Motivo" name="concept" value={form.concept} maxLength={LIMITS.descriptionMax} placeholder="Ej: Préstamo" onChange={(concept) => set({ concept })} error={errors.concept} />
        <TextField label="Fecha" name="date" type="date" value={form.date} onChange={(date) => set({ date })} error={errors.date} />
        <SelectField label="Cuenta donde esperas recibirlo" name="accountId" value={form.accountId ?? ''} empty="Sin definir" options={expected.options} onChange={(id) => set({ accountId: id || null })} error={errors.accountId} />
        <SelectField
          label="¿De qué cuenta salió? (opcional)"
          name="sourceAccountId"
          value={form.sourceAccountId ?? ''}
          empty="No salió de mis cuentas"
          options={source.options}
          onChange={(id) => set({ sourceAccountId: id || null })}
          error={errors.sourceAccountId}
          hint="Si prestaste dinero, se descuenta de esa cuenta sin contarlo como gasto."
        />
      </form>
      {status && (
        <HistoryList
          title="Cobros"
          empty="Aún no has registrado cobros."
          items={status.collections.map((c) => ({
            id: c.id,
            label: `Cobro en ${lookups.account(c.accountId)?.name ?? 'cuenta eliminada'}`,
            date: c.date,
            amount: c.amount,
            onRemove: () => void removeCollection(c.id, c.amount),
          }))}
        />
      )}
    </Sheet>
  );
}

function CollectSheet({ status, onClose }: { status: ReceivableStatus; onClose(): void }) {
  const { repos, today } = useApp();
  const { receivable, pending } = status;
  const accounts = useAssetAccounts();
  const { errors, clearError, saving, save } = useFormSave(onClose);
  // Lo habitual es cobrar todo: se propone el total pendiente y se puede reducir.
  const [amount, setAmount] = useState<number | null>(pending);
  const [accountId, setAccountId] = useState(accounts.options.some((o) => o.id === receivable.accountId) ? (receivable.accountId ?? '') : accounts.defaultId);
  const [date, setDate] = useState(today);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(
      () => repos.receivables.collect({ receivableId: receivable.id, accountId, amount: amount ?? 0, date }),
      amount === pending ? `${receivable.person} quedó al día` : 'Cobro parcial registrado',
    );
  };

  return (
    <Sheet
      title={`Cobro de ${receivable.person}`}
      onClose={onClose}
      footer={
        <button type="submit" form="collect-form" className="button button-primary button-grow" disabled={saving}>
          Registrar cobro
        </button>
      }
    >
      <form id="collect-form" className="form" onSubmit={submit} noValidate>
        <AmountField label="Valor cobrado" value={amount} onChange={(v) => { setAmount(v); clearError('amount'); }} error={errors.amount} />
        <p className="field-hint">Pendiente: {formatCOP(pending)}. Puedes registrar solo una parte.</p>
        <SelectField label="Cuenta donde lo recibiste" name="accountId" value={accountId} options={accounts.options} onChange={(id) => { setAccountId(id); clearError('accountId'); }} error={errors.accountId} />
        <TextField label="Fecha" name="date" type="date" value={date} onChange={(v) => { setDate(v); clearError('date'); }} error={errors.date} />
      </form>
    </Sheet>
  );
}
