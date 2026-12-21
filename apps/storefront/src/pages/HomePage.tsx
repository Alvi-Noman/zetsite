import { useEffect, useState } from 'react';
import { currentSearch, renderSections } from '@zetsite/theme-kit';
import { fetchPublishedPage, fetchPreviewPage, peekPublishedPage, type PublishedPage } from '../lib/api';
import { useThemeById } from '../hooks/useThemeById';
import { reportHomepageSpeed } from '../lib/reportSpeed';
import { CodedStorePage } from '../components/CodedStorePage';

const isPreview = () => !!new URLSearchParams(currentSearch()).get('preview');

export function HomePage({ storeSlug }: { storeSlug: string }) {
  const [data, setData] = useState<PublishedPage | null | undefined>(() =>
    isPreview() ? undefined : peekPublishedPage(storeSlug, 'home'),
  );
  const theme = useThemeById(data === undefined || data?.coded ? undefined : (data?.themeId ?? 'minimal'));

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const previewToken = params.get('preview');
    const previewPage = params.get('page') || 'home';

    const load = previewToken
      ? fetchPreviewPage(storeSlug, previewPage, previewToken)
      : fetchPublishedPage(storeSlug, 'home');

    load.then((result) => {
      if (!cancelled) setData(result);
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  const published = !!data && !isPreview();
  useEffect(() => {
    if (published) reportHomepageSpeed(storeSlug);
  }, [published, storeSlug]);

  if (data === undefined) {
    return <div className="px-6 py-24 text-center text-neutral-400">Loading…</div>;
  }

  if (data?.coded && !isPreview()) return <CodedStorePage storeSlug={storeSlug} page="home" />;

  if (data === null) {
    return (
      <div className="px-6 py-24 text-center text-neutral-400">
        This store hasn&apos;t published a homepage yet.
      </div>
    );
  }

  if (!theme) {
    return <div className="px-6 py-24 text-center text-neutral-400">Loading…</div>;
  }

  return <>{renderSections(data.sections, theme, storeSlug, { ignoreSchedule: isPreview() })}</>;
}
