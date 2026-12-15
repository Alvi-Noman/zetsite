import type { StarterTemplate } from '@zetsite/theme-minimal';
import clsx from 'clsx';
import Modal from '@/components/Modal';
import { Badge, Button } from '@/components/ui';

/**
 * Rough shape of each section type in the wireframe thumbnail, so a template
 * with no preview photo still shows what its page looks like.
 */
function SectionSketch({ type }: { type: string }) {
  if (type === 'announcementBar') return <div className="h-1.5 bg-ink-tertiary" />;
  if (type === 'header')
    return (
      <div className="flex items-center justify-between px-2 py-1.5">
        <div className="h-1.5 w-6 rounded-sm bg-ink-tertiary" />
        <div className="flex gap-1">
          <div className="h-1 w-3 rounded-sm bg-border-strong" />
          <div className="h-1 w-3 rounded-sm bg-border-strong" />
          <div className="h-1 w-3 rounded-sm bg-border-strong" />
        </div>
      </div>
    );
  if (/hero|slideshow|image|banner|countdown|video/i.test(type))
    return (
      <div className="flex h-10 flex-col items-center justify-center gap-1 bg-border">
        <div className="h-1.5 w-14 rounded-sm bg-ink-tertiary" />
        <div className="h-1 w-8 rounded-sm bg-border-strong" />
      </div>
    );
  if (/collection|product|featured|grid|gallery|testimonial|column|logo/i.test(type))
    return (
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-5 rounded-sm bg-border" />
        ))}
      </div>
    );
  if (type === 'footer') return <div className="h-4 bg-surface-secondary" />;
  return (
    <div className="space-y-1 px-4 py-1.5">
      <div className="h-1 w-full rounded-sm bg-border-strong" />
      <div className="h-1 w-2/3 rounded-sm bg-border-strong" />
    </div>
  );
}

function TemplatePreview({ template }: { template: StarterTemplate }) {
  if (template.previewImageUrl) {
    return <img src={template.previewImageUrl} alt="" loading="lazy" className="h-full w-full bg-photo object-cover" />;
  }
  return (
    <div className="mx-auto h-full w-4/5 overflow-hidden rounded-t-sm border-x border-t border-border bg-surface shadow-sm">
      {template.sections.slice(0, 9).map((s, i) => (
        <SectionSketch key={i} type={s.type} />
      ))}
    </div>
  );
}

export default function TemplatesModal({
  templates,
  onApply,
  onClose,
}: {
  templates: StarterTemplate[];
  onApply: (template: StarterTemplate) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title="Homepage templates"
      description="Replaces your current sections with a pre-built layout. Everything stays editable afterward."
      size="lg"
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((t, i) => (
          <div
            key={t.id}
            className={clsx(
              'flex flex-col overflow-hidden rounded-lg border bg-surface text-left transition-colors duration-[120ms]',
              i === 0 ? 'border-border-strong' : 'border-border hover:border-border-strong',
            )}
          >
            <button
              type="button"
              onClick={() => onApply(t)}
              aria-label={`Use ${t.name}`}
              className={clsx('relative block h-40 overflow-hidden bg-surface-secondary', !t.previewImageUrl && 'pt-4')}
            >
              <TemplatePreview template={t} />
              {i === 0 ? (
                <Badge tone="accent" className="absolute left-2 top-2">
                  Recommended
                </Badge>
              ) : null}
            </button>
            <div className="flex flex-1 flex-col gap-1 border-t border-border p-3">
              <p className="text-sm font-medium text-ink">{t.name}</p>
              {t.description ? <p className="line-clamp-2 text-xs text-ink-secondary">{t.description}</p> : null}
              <div className="mt-auto flex items-center justify-between pt-2">
                <span className="text-xs text-ink-tertiary">{t.sections.length} sections</span>
                <Button
                  variant={i === 0 ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => onApply(t)}
                >
                  Use template
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
