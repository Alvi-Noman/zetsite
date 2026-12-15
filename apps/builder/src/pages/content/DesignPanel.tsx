import type { ReactNode } from 'react';
import type { ThemeGlobalSettings } from '@zetsite/shared';
import ColorField from './fields/ColorField';
import FontPicker from './fields/FontPicker';
import { Segmented, SliderField } from './SectionStylePanel';
import { Button } from '@/components/ui';

type Buttons = NonNullable<ThemeGlobalSettings['buttons']>;
type Typography = NonNullable<ThemeGlobalSettings['typography']>;

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-border px-4 py-4 last:border-b-0">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-tertiary">{title}</h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

/**
 * Theme design settings: colors, a font for every typographic role, heading
 * treatment, button style and image corners — applied store-wide (storefront,
 * editor canvas and theme previews) through theme-kit's design layer.
 */
export default function DesignPanel({
  settings,
  themeDefaults,
  onChange,
}: {
  settings: ThemeGlobalSettings;
  /** The theme's own designed defaults, for "Reset to theme defaults". */
  themeDefaults: ThemeGlobalSettings;
  onChange: (settings: ThemeGlobalSettings) => void;
}) {
  const typo = settings.typography ?? {};
  const btn = settings.buttons ?? {};
  const setColor = (key: keyof ThemeGlobalSettings['colors'], v: string) => onChange({ ...settings, colors: { ...settings.colors, [key]: v } });
  const setFont = (key: keyof ThemeGlobalSettings['fonts'], v: string | undefined) => {
    const fonts = { ...settings.fonts, [key]: v };
    if (v === undefined) delete fonts[key];
    onChange({ ...settings, fonts: { ...fonts, heading: fonts.heading || 'Inter', body: fonts.body || 'Inter' } });
  };
  const setTypo = <K extends keyof Typography>(key: K, v: Typography[K] | undefined) =>
    onChange({ ...settings, typography: { ...typo, [key]: v } });
  const setBtn = <K extends keyof Buttons>(key: K, v: Buttons[K] | undefined) => onChange({ ...settings, buttons: { ...btn, [key]: v } });

  const pill = (btn.radius ?? 0) >= 999;

  return (
    <div>
      <Group title="Typography">
        <FontPicker label="Headings" value={settings.fonts.heading} onChange={(v) => setFont('heading', v ?? themeDefaults.fonts.heading)} />
        <FontPicker label="Body text" value={settings.fonts.body} onChange={(v) => setFont('body', v ?? themeDefaults.fonts.body)} />
        <FontPicker label="Buttons" value={settings.fonts.button} placeholder="Same as body" onChange={(v) => setFont('button', v)} />
        <FontPicker label="Navigation" value={settings.fonts.nav} placeholder="Same as body" onChange={(v) => setFont('nav', v)} />
        <SliderField
          label="Heading weight"
          value={typo.headingWeight}
          placeholder={700}
          min={300}
          max={900}
          step={100}
          unit=""
          onChange={(v) => setTypo('headingWeight', v)}
        />
        <Segmented
          label="Heading case"
          value={typo.headingCase ?? 'none'}
          options={[
            { value: 'none', label: 'As typed' },
            { value: 'uppercase', label: 'UPPER' },
            { value: 'capitalize', label: 'Title' },
          ]}
          onChange={(v) => setTypo('headingCase', v as Typography['headingCase'])}
        />
        <SliderField
          label="Heading letter spacing"
          value={typo.headingTracking}
          placeholder={0}
          min={-0.08}
          max={0.2}
          step={0.01}
          unit="em"
          onChange={(v) => setTypo('headingTracking', v)}
        />
      </Group>

      <Group title="Buttons">
        <Segmented
          label="Shape"
          value={pill ? 'pill' : 'custom'}
          options={[
            { value: 'custom', label: 'Corners' },
            { value: 'pill', label: 'Pill' },
          ]}
          onChange={(v) => setBtn('radius', v === 'pill' ? 999 : 6)}
        />
        {!pill ? (
          <SliderField label="Corner radius" value={btn.radius} placeholder={6} min={0} max={32} onChange={(v) => setBtn('radius', v)} />
        ) : null}
        <Segmented
          label="Shadow"
          value={btn.shadow ?? 'none'}
          options={[
            { value: 'none', label: 'None' },
            { value: 'soft', label: 'Soft' },
            { value: 'hard', label: 'Offset' },
          ]}
          onChange={(v) => setBtn('shadow', v as Buttons['shadow'])}
        />
        <Segmented
          label="Text case"
          value={btn.case ?? 'none'}
          options={[
            { value: 'none', label: 'As typed' },
            { value: 'uppercase', label: 'UPPERCASE' },
          ]}
          onChange={(v) => setBtn('case', v as Buttons['case'])}
        />
        <SliderField label="Text weight" value={btn.weight} placeholder={600} min={300} max={900} step={100} unit="" onChange={(v) => setBtn('weight', v)} />
        <SliderField
          label="Letter spacing"
          value={btn.tracking}
          placeholder={0}
          min={-0.05}
          max={0.25}
          step={0.01}
          unit="em"
          onChange={(v) => setBtn('tracking', v)}
        />
      </Group>

      <Group title="Images">
        <SliderField
          label="Product & collection image corners"
          value={settings.media?.radius}
          placeholder={0}
          min={0}
          max={40}
          onChange={(v) => onChange({ ...settings, media: { ...settings.media, radius: v } })}
        />
      </Group>

      <Group title="Colors">
        <ColorField label="Primary (buttons, cart)" value={settings.colors.primary} onChange={(v) => setColor('primary', v)} />
        <ColorField label="Accent (highlights, offset shadows)" value={settings.colors.accent} onChange={(v) => setColor('accent', v)} />
        <ColorField label="Background" value={settings.colors.background} onChange={(v) => setColor('background', v)} />
        <ColorField label="Text" value={settings.colors.text} onChange={(v) => setColor('text', v)} />
      </Group>

      <div className="space-y-3 px-4 py-4">
        <p className="text-xs text-ink-tertiary">
          Applies to the whole store in this theme. Any single heading, text or button can still use its own font from its
          Style tab.
        </p>
        <Button size="sm" variant="secondary" onClick={() => onChange(themeDefaults)}>
          Reset to theme defaults
        </Button>
      </div>
    </div>
  );
}
