import { Fragment } from 'react';
import { isFieldVisible, type SettingField } from '@zetsite/theme-kit';
import FieldRow from './FieldRow';

/**
 * Renders a section's (or block's) setting fields: hides fields whose
 * `visibleWhen` condition isn't met, and puts a heading above each run of
 * fields that share a `group`.
 */
export default function FieldList({
  fields,
  values,
  onChange,
  scope,
}: {
  fields: SettingField[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  /** What the fields belong to, so one section's upload never shows in the next one's. */
  scope: string;
}) {
  const resolved: Record<string, unknown> = {};
  for (const f of fields) resolved[f.key] = values[f.key] ?? f.default;
  const visible = fields.filter((f) => isFieldVisible(f, resolved));

  return (
    <>
      {visible.map((field, i) => {
        const startsGroup = field.group && field.group !== visible[i - 1]?.group;
        return (
          <Fragment key={`${scope}:${field.key}`}>
            {startsGroup ? (
              <p className={i > 0 ? 'border-t border-border pt-4 text-xs font-medium uppercase tracking-wide text-ink-tertiary' : 'text-xs font-medium uppercase tracking-wide text-ink-tertiary'}>
                {field.group}
              </p>
            ) : null}
            <FieldRow field={field} value={values[field.key] ?? field.default ?? ''} onChange={(v) => onChange(field.key, v)} />
          </Fragment>
        );
      })}
    </>
  );
}
