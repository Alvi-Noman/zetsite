import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchStorefrontThemeId, peekStorefrontThemeId, ShopSearchPage, type ThemeId } from '@zetsite/theme-kit';
import { useThemeById } from '../hooks/useThemeById';

export function SearchPage({ storeSlug }: { storeSlug: string }) {
  const [params] = useSearchParams();
  const query = (params.get('q') ?? '').trim();
  const [themeId, setThemeId] = useState<ThemeId | undefined>(() => peekStorefrontThemeId(storeSlug) as ThemeId | undefined);
  const theme = useThemeById(themeId);

  useEffect(() => {
    fetchStorefrontThemeId(storeSlug).then((id) => setThemeId(id as ThemeId));
  }, [storeSlug]);

  if (!theme) return <div className="min-h-[70vh]" />;
  const Template = theme.templates.Search ?? ShopSearchPage;
  return <Template key={query} storeSlug={storeSlug} query={query} />;
}
