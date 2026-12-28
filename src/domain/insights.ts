import type { BudgetStatus } from './budgets';
import { diffDays, formatShortDate, type PeriodPreset } from './dates';
import type { FinancialPosition } from './ledger';
import { formatCOP } from './money';
import type { PeriodAnalysis } from './stats';
import type { ISODate } from './types';

/**
 * SmartResumen: frases calculadas solo con los datos locales. Son reglas fijas
 * sobre cifras ya calculadas por stats, budgets y ledger; no hay IA ni red.
 */

export type InsightTone = 'info' | 'good' | 'warning' | 'danger';

/** Pantalla que amplía el dato (la interfaz la traduce a una ruta). */
export type InsightTarget = 'expenses' | 'analysis' | 'budgets' | 'incomes' | 'cards' | 'receivables' | 'accounts';

export interface Insight {
  id: string;
  tone: InsightTone;
  text: string;
  target: InsightTarget;
}

export interface InsightInput {
  preset: PeriodPreset;
  analysis: PeriodAnalysis;
  income: number;
  position: FinancialPosition;
  debtChange: number;
  /** Presupuestos activos, primero los más comprometidos. */
  budgets: readonly BudgetStatus[];
  categoryName(id: string): string;
  today: ISODate;
}

/** Una tarjeta con deuda avisa cuando faltan estos días o menos para su vencimiento. */
export const DUE_SOON_DAYS = 7;

const PERIOD_SUBJECT: Record<PeriodPreset, string> = {
  today: 'Hoy',
  week: 'Esta semana',
  month: 'Este mes',
  lastMonth: 'El mes anterior',
  year: 'Este año',
  custom: 'En este período',
};

const BUDGET_ADJECTIVE = { week: 'semanal', month: 'mensual', year: 'anual' } as const;

const percent = (ratio: number) => `${Math.round(Math.abs(ratio) * 100)}%`;

/** Avisos que requieren atención, primero los más graves. */
export function buildAlerts({ position, budgets, categoryName, today }: InsightInput): Insight[] {
  const alerts: Insight[] = [];
  for (const b of budgets) {
    if (b.level === 'ok') continue;
    const name = `presupuesto ${BUDGET_ADJECTIVE[b.budget.period]}${b.budget.categoryId ? ` de ${categoryName(b.budget.categoryId)}` : ''}`;
    alerts.push(
      b.level === 'over'
        ? {
            id: `budget-${b.budget.id}`,
            tone: 'danger',
            target: 'budgets',
            text: b.remaining < 0 ? `Superaste tu ${name} por ${formatCOP(-b.remaining)}.` : `Llegaste al límite de tu ${name}.`,
          }
        : { id: `budget-${b.budget.id}`, tone: 'warning', target: 'budgets', text: `Te quedan ${formatCOP(b.remaining)} de tu ${name}.` },
    );
  }
  for (const { account, balance } of position.assets) {
    if (balance !== null && balance < 0) {
      alerts.push({
        id: `negative-${account.id}`,
        tone: 'danger',
        target: 'accounts',
        text: `${account.name} aparece con saldo negativo (${formatCOP(balance)}). Revisa si falta un ingreso o ajusta el saldo.`,
      });
    }
  }
  for (const { account, debt, nextDue } of position.cards) {
    if (debt <= 0 || !nextDue) continue;
    const days = diffDays(today, nextDue);
    if (days > DUE_SOON_DAYS) continue;
    const when = days === 0 ? 'hoy' : days === 1 ? 'mañana' : `el ${formatShortDate(nextDue)}`;
    alerts.push({ id: `due-${account.id}`, tone: 'warning', target: 'cards', text: `El pago de ${account.name} vence ${when}: debes ${formatCOP(debt)}.` });
  }
  return alerts.sort((a, b) => Number(b.tone === 'danger') - Number(a.tone === 'danger'));
}

/** Resumen del período y de la situación actual. Solo incluye frases con datos que las respalden. */
export function buildInsights(input: InsightInput): Insight[] {
  const { preset, analysis, income, position, debtChange, budgets, categoryName } = input;
  const { stats, comparison } = analysis;
  const subject = PERIOD_SUBJECT[preset];
  const items: Insight[] = [];

  if (stats.count > 0) {
    const verb = comparison.ranges.partial || preset === 'today' ? 'llevas' : 'registraste';
    items.push({ id: 'spent', tone: 'info', target: 'expenses', text: `${subject} ${verb} ${formatCOP(stats.total)} en gastos.` });
  }
  if (comparison.change !== null) {
    const pct = Math.round(comparison.change * 100);
    const moment = comparison.ranges.partial ? 'que a esta altura del período anterior' : 'que en el período anterior';
    items.push(
      pct === 0
        ? { id: 'change', tone: 'info', target: 'analysis', text: 'Tu gasto es prácticamente igual al del período anterior.' }
        : { id: 'change', tone: pct > 0 ? 'warning' : 'good', target: 'analysis', text: `Has gastado ${percent(comparison.change)} ${pct > 0 ? 'más' : 'menos'} ${moment}.` },
    );
  }
  if (stats.topCategory) {
    items.push({
      id: 'top-category',
      tone: 'info',
      target: 'analysis',
      text: `Tu categoría con mayor gasto es ${categoryName(stats.topCategory.id)}: ${formatCOP(stats.topCategory.total)} (${percent(stats.topCategory.share)}).`,
    });
  }
  if (comparison.projected !== null && stats.count > 0) {
    items.push({
      id: 'projection',
      tone: 'info',
      target: 'analysis',
      text: `Al ritmo actual podrías terminar el período con aproximadamente ${formatCOP(comparison.projected)} de gastos.`,
    });
  }
  if (income > 0) {
    const net = income - stats.total;
    items.push({
      id: 'net',
      tone: net >= 0 ? 'good' : 'warning',
      target: 'incomes',
      text: net >= 0 ? `Tus ingresos superan tus gastos en ${formatCOP(net)}.` : `Has gastado ${formatCOP(-net)} más de lo que ingresaste.`,
    });
  }
  // Los presupuestos en alerta ya se avisan aparte: aquí solo el general si va bien.
  const general = budgets.find((b) => b.budget.categoryId === null && b.level === 'ok');
  if (general) {
    items.push({
      id: 'budget',
      tone: 'good',
      target: 'budgets',
      text: `Tu presupuesto ${BUDGET_ADJECTIVE[general.budget.period]} está utilizado en ${percent(general.ratio)}.`,
    });
  }
  if (debtChange !== 0) {
    items.push({
      id: 'debt',
      tone: debtChange > 0 ? 'warning' : 'good',
      target: 'cards',
      text: `Tu deuda de tarjetas ${debtChange > 0 ? 'aumentó' : 'disminuyó'} ${formatCOP(Math.abs(debtChange))} en el período.`,
    });
  }
  if (position.receivable > 0) {
    items.push({ id: 'receivable', tone: 'info', target: 'receivables', text: `Tienes ${formatCOP(position.receivable)} pendientes por cobrar.` });
  }
  return items;
}
