import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';

export type RecordingResult = 'ordered' | 'checkout' | 'left';
export type Device = 'phone' | 'tablet' | 'computer';

export interface Recording {
  id: string;
  startedAt: string;
  expiresAt: string;
  seconds: number;
  device: Device;
  /** Website the shopper came from; null when they typed the address or it isn't known. */
  source: string | null;
  pages: { path: string; name: string | null; at: number }[];
  clicks: number;
  result: RecordingResult;
}

interface RecordingList {
  recordings: Recording[];
  more: boolean;
  counts: Record<RecordingResult | 'all', number>;
  averageSeconds: number;
  enabled: boolean;
  /** No room for new recordings until older ones are deleted. */
  full: boolean;
  keepDays: number;
}
type Pages = InfiniteData<RecordingList, string | null>;

const LIST_KEY = ['recordings'];

export function useRecordings(result: RecordingResult | 'all', device: Device | '') {
  return useInfiniteQuery({
    queryKey: [...LIST_KEY, result, device],
    queryFn: ({ pageParam }): Promise<RecordingList> =>
      api
        .get('/recordings', {
          params: { result: result === 'all' ? undefined : result, device: device || undefined, before: pageParam ?? undefined },
        })
        .then((res) => res.data),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => (last.more ? last.recordings[last.recordings.length - 1].startedAt : undefined),
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
}

/** One recording: shown from the list's copy at once when there is one. */
export function useRecording(id: string) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['recording', id],
    queryFn: (): Promise<Recording> => api.get(`/recordings/${id}`).then((res) => res.data.recording),
    initialData: () =>
      client
        .getQueriesData<Pages>({ queryKey: LIST_KEY })
        .flatMap(([, data]) => data?.pages.flatMap((p) => p.recordings) ?? [])
        .find((r) => r.id === id),
    initialDataUpdatedAt: 0,
    retry: false,
  });
}

/** Removes a recording from the screen first and saves behind, with Undo. */
export function useDeleteRecording() {
  const client = useQueryClient();
  return async (recording: Recording) => {
    await client.cancelQueries({ queryKey: LIST_KEY });
    client.setQueriesData<Pages>({ queryKey: LIST_KEY }, (data) =>
      data && {
        ...data,
        pages: data.pages.map((p) => ({
          ...p,
          recordings: p.recordings.filter((r) => r.id !== recording.id),
          counts: { ...p.counts, all: p.counts.all - 1, [recording.result]: p.counts[recording.result] - 1 },
        })),
      },
    );
    const refresh = () => client.invalidateQueries({ queryKey: LIST_KEY });
    const deleted = api.delete(`/recordings/${recording.id}`).then(refresh, () => {
      showToast({ message: 'Couldn’t delete the recording. Try again.', tone: 'danger' });
      return refresh();
    });
    showToast({
      message: 'Recording deleted',
      onUndo: () =>
        void deleted
          .then(() => api.post(`/recordings/${recording.id}/restore`))
          .catch(() => showToast({ message: 'Couldn’t bring the recording back.', tone: 'danger' }))
          .then(refresh),
    });
  };
}

export function useSetRecordingOn() {
  const client = useQueryClient();
  const show = (enabled: boolean) =>
    client.setQueriesData<Pages>({ queryKey: LIST_KEY }, (data) => data && { ...data, pages: data.pages.map((p) => ({ ...p, enabled })) });
  return async (enabled: boolean) => {
    await client.cancelQueries({ queryKey: LIST_KEY });
    show(enabled);
    try {
      await api.put('/recordings/settings', { enabled });
      showToast({ message: enabled ? 'Recording is on' : 'Recording is off' });
    } catch {
      show(!enabled);
      showToast({ message: 'Couldn’t save that. Try again.', tone: 'danger' });
    }
  };
}

export const RESULT: Record<RecordingResult, { label: string; tone: 'success' | 'warning' | 'neutral' }> = {
  ordered: { label: 'Ordered', tone: 'success' },
  checkout: { label: 'Left at checkout', tone: 'warning' },
  left: { label: 'Left', tone: 'neutral' },
};

export const DEVICE: Record<Device, string> = { phone: 'Phone', tablet: 'Tablet', computer: 'Computer' };

const PAGES: Record<string, string> = { '/': 'Home', '/cart': 'Cart', '/checkout': 'Checkout', '/order-confirmed': 'Order confirmed' };

export function pageName({ path, name }: { path: string; name: string | null }): string {
  if (PAGES[path]) return PAGES[path];
  if (name) return name;
  let last = path.split('/').filter(Boolean).pop() ?? path;
  try {
    last = decodeURIComponent(last);
  } catch {
    // Not a valid address; show it as it came.
  }
  return last.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/** The pages in the order they were opened, without reloads of the same page. */
export function visitedPages(recording: Recording) {
  return recording.pages.filter((p, i, all) => p.path !== all[i - 1]?.path).map((p) => ({ label: pageName(p), at: p.at }));
}

export function sourceName(source: string | null): string {
  if (!source) return 'Direct';
  for (const name of ['Facebook', 'Instagram', 'TikTok', 'YouTube', 'Google']) if (source.includes(`${name.toLowerCase()}.`)) return name;
  return source;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
