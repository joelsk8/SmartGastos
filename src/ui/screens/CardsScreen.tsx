import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { buildPath, ROUTES } from '../../app/router';
import { usePosition } from '../../app/useAnalysis';
import { useFormSave } from '../../app/useFormSave';
import { useLookups } from '../../app/useLookups';
import { formatShortDate } from '../../domain/dates';
import type { CardStatus } from '../../domain/ledger';
import { formatCOP } from '../../domain/money';
import { isGenericCard } from '../../domain/seed';
import { useCatalogActions } from '../catalog/useCatalogActions';
import { accentFor } from '../components/accent';
import { AmountField } from '../components/AmountField';
import { BigNumber } from '../components/BigNumber';
import { EmptyState } from '../components/Feedback';
import { SelectField, TextField } from '../components/Fields';
import { Icon } from '../components/Icon';
import { IconDisc } from '../components/IconDisc';
import { Card, ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { HistoryList } from '../money/HistoryList';
import { useAssetAccounts } from '../money/useAssetAccounts';

const NEW_CARD = buildPath(ROUTES.accounts, { nueva: 'tarjeta' });
const RECENT_PURCHASES = 10;

type Open = { cardId: string; view: 'detail' | 'pay' | 'merge' } | null;

export function CardsScreen() {
  const { cards, debt } = usePosition();
  const [open, setOpen] = useState<Open>(null);
  const active = cards.filter((c) => !c.account.archived);
  const inactive = cards.filter((c) => c.account.archived);
  // Una tarjeta sin nombre propio junto a otra identificada suele ser la misma, registrada dos veces.
  const generic = cards.some((c) => !isGenericCard(c.account)) ? cards.find((c) => isGenericCard(c.account)) : undefined;
  const current = cards.find((c) => c.account.id === open?.cardId);

  const list = (items: CardStatus[]) => (
    <ul className="expense-list">
      {items.map((c) => (
        <CardItem key={c.account.id} card={c} onOpen={(view) => setOpen({ cardId: c.account.id, view })} />
      ))}
    </ul>
  );

  return (
    <div className="screen">
      <ScreenHeader
        title="Tarjetas y deudas"
        back={ROUTES.more}
        action={
          <a href={`#${NEW_CARD}`} className="button button-primary button-small">
            <Icon name="plus" size={18} /> Nueva
          </a>
        }
      />
      <p className="screen-intro">
        Lo que compras con una tarjeta cuenta como gasto y aumenta su deuda, sin tocar tu dinero disponible. Al pagarla baja la deuda y el
        saldo de la cuenta que uses; el pago no se cuenta como otro gasto.
      </p>

      {cards.length === 0 ? (
        <Card>
          <EmptyState icon="card" title="No tienes tarjetas de crédito">
            <a href={`#${NEW_CARD}`} className="button button-primary">
              Agregar tarjeta
            </a>
          </EmptyState>
        </Card>
      ) : (
        <>
          <section className="hero hero-contrast" aria-label="Deuda total">
            <span className="hero-label">Deuda total</span>
            <BigNumber value={formatCOP(debt)} testId="total-debt" />
            <span className="hero-compare">
              {active.length} {active.length === 1 ? 'tarjeta activa' : 'tarjetas activas'}
            </span>
          </section>
          {generic && (
            <p className="origin-note">
              <Icon name="card" size={16} />
              <span>
                ¿“{generic.account.name}” es la misma que otra de tus tarjetas?{' '}
                <button type="button" className="link" onClick={() => setOpen({ cardId: generic.account.id, view: 'merge' })}>
                  Unirlas
                </button>
              </span>
            </p>
          )}
          {active.length > 0 && <Card title="Activas">{list(active)}</Card>}
          {inactive.length > 0 && <Card title="Inactivas">{list(inactive)}</Card>}
        </>
      )}
      {current && open?.view === 'detail' && (
        <CardDetailSheet
          card={current}
          onMerge={cards.length > 1 ? () => setOpen({ cardId: current.account.id, view: 'merge' }) : undefined}
          onPay={() => setOpen({ cardId: current.account.id, view: 'pay' })}
          onClose={() => setOpen(null)}
        />
      )}
      {current && open?.view === 'pay' && <PaymentSheet card={current} onClose={() => setOpen(null)} />}
      {current && open?.view === 'merge' && <MergeSheet card={current} others={cards.filter((c) => c !== current)} onClose={() => setOpen(null)} />}
    </div>
  );
}

const debtText = (debt: number) => (debt > 0 ? 'Deuda pendiente' : debt < 0 ? 'Saldo a favor' : 'Sin deuda');

function CardItem({ card, onOpen }: { card: CardStatus; onOpen(view: 'detail' | 'pay'): void }) {
  const { account, debt, nextDue } = card;
  return (
    <li className="recurring-item">
      <button type="button" className="expense-row" onClick={() => onOpen('detail')}>
        <span className="sr-only">Ver </span>
        <IconDisc icon={account.icon} color={accentFor(account.id)} fallback="credit-card" />
        <span className="expense-main">
          <span className="expense-desc">{account.name}</span>
          <span className="expense-detail">
            {debt > 0 && nextDue ? `Vence ${formatShortDate(nextDue)}` : debtText(debt)}
          </span>
        </span>
        <span className="expense-side">
          <span className="expense-amount">{formatCOP(Math.abs(debt))}</span>
        </span>
      </button>
      {debt > 0 && (
        <div className="recurring-actions single">
          <button type="button" className="button button-primary button-small" onClick={() => onOpen('pay')}>
            Registrar pago<span className="sr-only"> de {account.name}</span>
          </button>
        </div>
      )}
    </li>
  );
}

function CardDetailSheet({ card, onPay, onMerge, onClose }: { card: CardStatus; onPay(): void; onMerge?: () => void; onClose(): void }) {
  const { data, repos, confirm } = useApp();
  const lookups = useLookups();
  const { run } = useCatalogActions();
  const { account, debt, nextDue, payments } = card;
  const purchases = data.expenses.filter((e) => e.accountId === account.id);

  const removePayment = async (id: string, amount: number) => {
    const ok = await confirm({
      title: 'Eliminar pago',
      message: `La deuda de ${account.name} volverá a subir ${formatCOP(amount)} y el dinero regresará a la cuenta de origen.`,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok) await run(() => repos.cardPayments.remove(id), 'Pago eliminado');
  };

  return (
    <Sheet
      title={account.name}
      onClose={onClose}
      footer={
        <>
          <a href={`#${buildPath(ROUTES.accounts, { editar: account.id })}`} className="button button-secondary">
            Editar
          </a>
          <button type="button" className="button button-primary button-grow" onClick={onPay} disabled={debt <= 0}>
            Registrar pago
          </button>
        </>
      }
    >
      <p className="origin-note">
        <Icon name="card" size={16} />
        <span>
          {debtText(debt)}
          {debt !== 0 && (
            <>
              : <strong>{formatCOP(Math.abs(debt))}</strong>
            </>
          )}
          {debt > 0 && nextDue && ` · vence ${formatShortDate(nextDue)}`}
        </span>
      </p>
      <HistoryList
        title="Pagos"
        empty="Aún no has registrado pagos."
        items={payments.map((p) => ({
          id: p.id,
          label: `Pago desde ${lookups.account(p.accountId)?.name ?? 'cuenta eliminada'}`,
          date: p.date,
          amount: p.amount,
          onRemove: () => void removePayment(p.id, p.amount),
        }))}
      />
      <HistoryList
        title={purchases.length > RECENT_PURCHASES ? 'Últimas compras' : 'Compras'}
        empty="Aún no hay compras con esta tarjeta."
        items={purchases.slice(0, RECENT_PURCHASES).map((e) => ({ id: e.id, label: e.description, date: e.date, amount: e.amount }))}
      />
      {onMerge && (
        <button type="button" className="chip merge-action" onClick={onMerge}>
          Unir con otra tarjeta
        </button>
      )}
    </Sheet>
  );
}

/** Une dos cuentas que representan la misma tarjeta, sin perder compras, pagos ni deuda. */
function MergeSheet({ card, others, onClose }: { card: CardStatus; others: CardStatus[]; onClose(): void }) {
  const { repos } = useApp();
  const { saving, save } = useFormSave(onClose);
  const preferred = others.find((c) => !c.account.archived && !isGenericCard(c.account)) ?? others[0];
  const [targetId, setTargetId] = useState(preferred?.account.id ?? '');
  const target = others.find((c) => c.account.id === targetId);
  if (!target) return null;

  return (
    <Sheet
      title={`Unir ${card.account.name}`}
      size="small"
      onClose={onClose}
      footer={
        <button
          type="button"
          className="button button-primary button-grow"
          disabled={saving}
          onClick={() => void save(() => repos.cardPayments.mergeCards(card.account.id, target.account.id), `Unida con ${target.account.name}`)}
        >
          Unir tarjetas
        </button>
      }
    >
      <div className="form">
        <SelectField
          label="Es la misma tarjeta que"
          name="targetId"
          value={targetId}
          options={others.map((c) => ({ id: c.account.id, label: c.account.name }))}
          onChange={setTargetId}
        />
        <p className="card-note">
          Las compras, los pagos y la deuda de {card.account.name} pasarán a {target.account.name}, que quedará con una deuda de{' '}
          <strong>{formatCOP(Math.max(card.debt + target.debt, 0))}</strong>. {card.account.name} dejará de existir. No se puede deshacer.
        </p>
      </div>
    </Sheet>
  );
}

function PaymentSheet({ card, onClose }: { card: CardStatus; onClose(): void }) {
  const { repos, today } = useApp();
  const accounts = useAssetAccounts();
  const { errors, clearError, saving, save } = useFormSave(onClose);
  const [amount, setAmount] = useState<number | null>(null);
  const [accountId, setAccountId] = useState(accounts.defaultId);
  const [date, setDate] = useState(today);
  const { account, debt } = card;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save(
      () => repos.cardPayments.create({ cardId: account.id, accountId, amount: amount ?? 0, date }),
      amount === debt ? `${account.name} quedó sin deuda` : 'Pago registrado',
    );
  };

  return (
    <Sheet
      title={`Pagar ${account.name}`}
      onClose={onClose}
      footer={
        <button type="submit" form="payment-form" className="button button-primary button-grow" disabled={saving}>
          Registrar pago
        </button>
      }
    >
      <form id="payment-form" className="form" onSubmit={submit} noValidate>
        <AmountField label="Valor del pago" value={amount} onChange={(v) => { setAmount(v); clearError('amount'); }} error={errors.amount} />
        <button type="button" className="chip" onClick={() => { setAmount(debt); clearError('amount'); }}>
          Pagar todo: {formatCOP(debt)}
        </button>
        <SelectField
          label="Pagar desde"
          name="accountId"
          value={accountId}
          options={accounts.options}
          onChange={(id) => { setAccountId(id); clearError('accountId'); }}
          error={errors.accountId}
          hint={accounts.balanceOf(accountId) === null ? 'Esta cuenta no tiene saldo indicado: la deuda bajará, pero tu disponible no cambiará.' : undefined}
        />
        <TextField label="Fecha" name="date" type="date" value={date} onChange={(v) => { setDate(v); clearError('date'); }} error={errors.date} />
      </form>
    </Sheet>
  );
}
