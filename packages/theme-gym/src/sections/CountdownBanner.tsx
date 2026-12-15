import { useEffect, useState } from 'react';
import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { initialNow, ALIGN_FIELD, ALIGN_CLASS, type ContentAlign } from '@zetsite/theme-kit';

export interface CountdownBannerSettings {
  targetDate: string;
  expiredText: string;
  backgroundColor: string;
  textColor: string;
  align: ContentAlign;
  hideWhenExpired: boolean;
}

export const countdownBannerSchema: SectionSchema = {
  type: 'countdownBanner',
  label: 'Countdown timer',
  allowedBlockTypes: ['heading'],
  defaultBlocks: [{ type: 'heading', settings: { text: 'Sale ends in', size: 'sm' } }],
  fields: [
    { key: 'targetDate', type: 'text', label: 'Target date/time (ISO)', default: '', tab: 'content' },
    { key: 'expiredText', type: 'text', label: 'Text after expiry', default: 'Offer has ended', tab: 'content' },
    { key: 'backgroundColor', type: 'color', label: 'Background color', default: '#151517', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
    ALIGN_FIELD,
    { key: 'hideWhenExpired', type: 'boolean', label: 'Hide section entirely when expired', default: false, tab: 'advanced' },
  ],
  defaultSettings: {
    targetDate: '',
    expiredText: 'Offer has ended',
    backgroundColor: '#151517',
    textColor: '#ffffff',
    align: 'center',
    hideWhenExpired: false,
  },
};

function useCountdown(targetDate: string) {
  const [remaining, setRemaining] = useState(() => (targetDate ? new Date(targetDate).getTime() - initialNow() : 0));

  useEffect(() => {
    if (!targetDate) return;
    const timer = setInterval(() => setRemaining(new Date(targetDate).getTime() - Date.now()), 1000);
    return () => clearInterval(timer);
  }, [targetDate]);

  return remaining;
}

export function CountdownBanner({ settings, renderBlocks }: SectionComponentProps<CountdownBannerSettings>) {
  const remaining = useCountdown(settings.targetDate);
  const expired = settings.targetDate ? remaining <= 0 : false;

  const days = Math.max(0, Math.floor(remaining / 86400000));
  const hours = Math.max(0, Math.floor((remaining % 86400000) / 3600000));
  const minutes = Math.max(0, Math.floor((remaining % 3600000) / 60000));
  const seconds = Math.max(0, Math.floor((remaining % 60000) / 1000));

  const align = ALIGN_CLASS[settings.align] ?? ALIGN_CLASS.center;

  if (expired && settings.hideWhenExpired) return null;

  const units = [
    { value: days, label: 'Days' },
    { value: hours, label: 'Hrs' },
    { value: minutes, label: 'Min' },
    { value: seconds, label: 'Sec' },
  ];

  return (
    <div className="px-5 py-12 md:px-10 md:py-14" style={{ backgroundColor: settings.backgroundColor, color: settings.textColor }}>
      {expired ? (
        <p className={`flex flex-col text-sm font-extrabold uppercase tracking-widest ${align}`}>{settings.expiredText}</p>
      ) : (
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 md:flex-row md:justify-between">
          <div className="text-center md:text-left">{renderBlocks?.()}</div>
          <div className="flex gap-2 md:gap-3" role="timer">
            {units.map((u) => (
              <div key={u.label} className="flex min-w-[64px] flex-col items-center border-2 border-current px-2 py-2 md:min-w-[88px] md:py-3">
                <span className="zs-font-heading tabular-nums" style={{ fontSize: 'clamp(30px, 4.2cqw, 56px)', lineHeight: 1 }}>
                  {String(u.value).padStart(2, '0')}
                </span>
                <span className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.2em] opacity-70">{u.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
