import { buildPath, ROUTES } from '../../app/router';
import type { FinancialPosition } from '../../domain/ledger';
import { formatCOP } from '../../domain/money';
import { BigNumber } from '../components/BigNumber';
import { Card } from '../components/ScreenHeader';

const names = new Intl.ListFormat('es-CO', { type: 'conjunction' });
const MAX_NAMES = 3;

/** Situación a hoy: dinero disponible, lo que se debe y lo que falta por cobrar. No depende del período. */
export function MoneyCard({ position }: { position: FinancialPosition }) {
  const known = position.assets.filter((s) => s.balance !== null).map((s) => s.account.name);
  const listed = known.length > MAX_NAMES ? [...known.slice(0, MAX_NAMES), `${known.length - MAX_NAMES} más`] : known;
  return (
    <Card
      title="Tu dinero hoy"
      action={
        <a href={`#${buildPath(ROUTES.incomes, { nuevo: '1' })}`} className="link">
          Agregar ingreso
        </a>
      }
    >
      <div className="money-available">
        <span className="money-label">Disponible</span>
        <BigNumber value={position.available === null ? 'Sin saldo' : formatCOP(position.available)} testId="available" />
        <p className="card-note">
          {position.available === null ? 'Indica cuánto tienes en tus cuentas para calcularlo. ' : `En ${names.format(listed)}. `}
          <a href={`#${ROUTES.accounts}`} className="link">
            {position.available === null ? 'Indicar saldos' : 'Ver cuentas'}
          </a>
          {' · '}
          <a href={`#${buildPath(ROUTES.transfers, { nuevo: '1' })}`} className="link">
            Transferir
          </a>
        </p>
      </div>
      <div className="money-tiles">
        <a href={`#${ROUTES.cards}`} className="money-tile">
          <span className="money-label">Debes</span>
          <BigNumber value={formatCOP(position.debt)} testId="debt" />
        </a>
        <a href={`#${ROUTES.receivables}`} className="money-tile">
          <span className="money-label">Te deben</span>
          <BigNumber value={formatCOP(position.receivable)} testId="receivable" />
        </a>
      </div>
    </Card>
  );
}
