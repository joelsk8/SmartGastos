import {
  Archive,
  ArchiveX,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  DatabaseBackup,
  Download,
  Ellipsis,
  FileSpreadsheet,
  Funnel,
  Hand,
  HandCoins,
  House,
  List,
  PiggyBank,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Save,
  Search,
  SearchX,
  Settings,
  Tags,
  Target,
  Trash,
  TrendingUp,
  TriangleExclamationPoint,
  Upload,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';

/** Íconos de la interfaz (Lucide). Los nombres se conservan para no tocar las pantallas. */
const ICONS = {
  home: House,
  list: List,
  plus: Plus,
  chart: ChartColumn,
  more: Ellipsis,
  search: Search,
  searchX: SearchX,
  close: X,
  trash: Trash,
  filter: Funnel,
  chevronRight: ChevronRight,
  chevronLeft: ChevronLeft,
  download: Download,
  upload: Upload,
  archive: Archive,
  unarchive: ArchiveX,
  restore: RotateCcw,
  check: Check,
  save: Save,
  tag: Tags,
  wallet: Wallet,
  card: CreditCard,
  database: DatabaseBackup,
  bolt: Zap,
  edit: Pencil,
  copy: Copy,
  target: Target,
  alert: TriangleExclamationPoint,
  repeat: Repeat,
  book: BookOpen,
  file: FileSpreadsheet,
  calendar: CalendarDays,
  receipt: Receipt,
  hand: Hand,
  piggyBank: PiggyBank,
  settings: Settings,
  trending: TrendingUp,
  arrowUp: ArrowUpRight,
  arrowDown: ArrowDownLeft,
  transfer: ArrowLeftRight,
  handCoins: HandCoins,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  const Component = ICONS[name];
  return (
    <Component
      className={className}
      size={size}
      strokeWidth={name === 'more' ? 2.75 : 2}
      aria-hidden="true"
      focusable="false"
    />
  );
}
