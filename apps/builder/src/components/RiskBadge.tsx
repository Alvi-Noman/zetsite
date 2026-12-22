import { Badge } from '@/components/ui';
import type { RiskLevel } from '@/lib/queries';

const LABEL: Record<RiskLevel, string> = { low: 'Low risk', medium: 'Medium risk', high: 'High risk' };
const TONE = { low: 'success', medium: 'warning', high: 'danger' } as const;

/** An order's fraud risk, in words as well as colour. */
export default function RiskBadge({ level, quiet = false }: { level: RiskLevel; quiet?: boolean }) {
  return quiet ? (
    <Badge dot tone={TONE[level]}>
      {LABEL[level]}
    </Badge>
  ) : (
    <Badge tone={TONE[level]}>{LABEL[level]}</Badge>
  );
}

export const RISK_LABEL = LABEL;
