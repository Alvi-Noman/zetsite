import { api } from '@/lib/api';

/** The store's theme made as code: whether there is one, and whether shoppers see it. */
export interface CodedThemeState {
  draft: unknown;
  published: boolean;
  active: boolean;
  publishedAt: string | null;
}

export const codedThemeQuery = {
  queryKey: ['coded-theme'],
  queryFn: (): Promise<CodedThemeState> => api.get('/themes/coded').then((r) => r.data),
};
