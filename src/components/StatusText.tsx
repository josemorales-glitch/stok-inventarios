import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { STOCK_STATUS_LABELS, type StockStatus } from '../types/inventory';

interface StatusTextProps {
  status: StockStatus;
  compact?: boolean;
}

const STATUS_STYLE: Record<
  StockStatus,
  { color: string; Icon: typeof CheckCircle2 }
> = {
  agotado: { color: 'text-red-400', Icon: XCircle },
  bajo: { color: 'text-amber-400', Icon: AlertTriangle },
  optimo: { color: 'text-emerald-400', Icon: CheckCircle2 },
  exceso: { color: 'text-[#A78BFA]', Icon: ArrowUpRight },
};

export function StatusText({ status, compact = false }: StatusTextProps) {
  const { color, Icon } = STATUS_STYLE[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}
    >
      <Icon className={compact ? 'w-3.5 h-3.5 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{STOCK_STATUS_LABELS[status]}</span>
    </span>
  );
}
