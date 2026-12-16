import { useCallback, useEffect, useRef, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';
import type { ImageVariants } from '@/components/ui';

// The store's file library (services/api-service/src/utils/media.ts). Every
// upload in the admin goes through uploadFile(), and the API lists it there.

export type MediaType = 'image' | 'video' | '3d';

export interface MediaItem {
  id: string;
  url: string;
  type: MediaType;
  name: string;
  variants?: ImageVariants;
  width: number | null;
  height: number | null;
  /** Size of the file as it was uploaded. */
  bytes: number | null;
  createdAt: string;
}

interface MediaList {
  files: MediaItem[];
  next: string | null;
  counts: Record<MediaType | 'all', number>;
}
type Pages = InfiniteData<MediaList, string | null>;

const LIST_KEY = ['media'];
const MAX_MB = 50;
/** More at once would only queue on the server, which resizes each photo. */
const AT_ONCE = 2;

// Named types rather than image/*: iPhones then hand over a JPEG, not a HEIC.
export const ACCEPT_IMAGES = 'image/jpeg,image/png,image/webp,image/avif,image/gif';
export const ACCEPT_ALL = `${ACCEPT_IMAGES},video/mp4,video/webm,video/quicktime,.glb,.gltf`;

export function useMedia(search: string, type: MediaType | 'all') {
  return useInfiniteQuery({
    queryKey: [...LIST_KEY, type, search],
    queryFn: ({ pageParam }): Promise<MediaList> =>
      api
        .get('/media', { params: { search: search || undefined, type: type === 'all' ? undefined : type, before: pageParam ?? undefined } })
        .then((res) => res.data),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next ?? undefined,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });
}

/** Uploads one file and returns its library entry. Throws an Error whose message can be shown. */
export async function uploadFile(file: File, onProgress?: (percent: number) => void): Promise<MediaItem> {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Files can be up to ${MAX_MB} MB`);
  const formData = new FormData();
  formData.append('file', file);
  try {
    const res = await api.post('/uploads', formData, {
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    });
    return res.data.file;
  } catch (err: any) {
    const tooBig = err?.response?.status === 413;
    throw new Error(
      err?.response?.data?.message ?? (tooBig ? 'The server refused this file because it’s too big' : 'Upload failed. Check your connection and try again'),
    );
  }
}

const fits = (item: MediaItem, key: readonly unknown[]) => (key[1] === 'all' || key[1] === item.type) && !key[2];

/** Puts a new upload at the top of the lists already on screen. */
function showInLists(client: QueryClient, item: MediaItem) {
  for (const [key, data] of client.getQueriesData<Pages>({ queryKey: LIST_KEY })) {
    if (!data || !fits(item, key)) continue;
    const isNew = !data.pages.some((p) => p.files.some((f) => f.id === item.id));
    client.setQueryData<Pages>(key, {
      ...data,
      pages: data.pages.map((p, i) => ({
        ...p,
        files: [...(i === 0 ? [item] : []), ...p.files.filter((f) => f.id !== item.id)],
        counts: isNew ? { ...p.counts, all: p.counts.all + 1, [item.type]: p.counts[item.type] + 1 } : p.counts,
      })),
    });
  }
}

export interface UploadInProgress {
  key: string;
  name: string;
  /** 100 while the server is making the smaller copies. */
  percent: number;
  error?: string;
}

/** Uploads files a couple at a time and reports on each one. */
export function useUploader() {
  const client = useQueryClient();
  const [uploads, setUploads] = useState<UploadInProgress[]>([]);

  const change = useCallback((key: string, patch: Partial<UploadInProgress> | null) => {
    setUploads((all) => (patch ? all.map((u) => (u.key === key ? { ...u, ...patch } : u)) : all.filter((u) => u.key !== key)));
  }, []);

  /** Calls `onDone` as each file lands, so one failure doesn't hold up the others. */
  const upload = useCallback(
    async (files: File[], onDone?: (item: MediaItem) => void) => {
      const queue = files.map((file) => ({ file, key: crypto.randomUUID() }));
      if (!queue.length) return;
      setUploads((all) => [...all.filter((u) => !u.error), ...queue.map(({ file, key }) => ({ key, name: file.name, percent: 0 }))]);
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const { file, key } = next;
          try {
            const item = await uploadFile(file, (percent) => change(key, { percent }));
            showInLists(client, item);
            change(key, null);
            onDone?.(item);
          } catch (error) {
            change(key, { error: (error as Error).message });
          }
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, worker));
      void client.invalidateQueries({ queryKey: LIST_KEY });
    },
    [client, change],
  );

  return {
    uploads,
    upload,
    dismiss: useCallback((key: string) => change(key, null), [change]),
    uploading: uploads.some((u) => !u.error),
  };
}

/** Uploads pictures pasted with Ctrl V, such as a screenshot. */
export function usePasteUpload(onFiles: (files: File[]) => void) {
  const latest = useRef(onFiles);
  latest.current = onFiles;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.length) return;
      e.preventDefault();
      latest.current(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);
}

/** Renames or removes a file on screen first and saves behind. */
export function useMediaActions() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: LIST_KEY });
  const edit = async (change: (page: MediaList) => MediaList) => {
    await client.cancelQueries({ queryKey: LIST_KEY });
    client.setQueriesData<Pages>({ queryKey: LIST_KEY }, (data) => data && { ...data, pages: data.pages.map(change) });
  };

  return {
    async rename(item: MediaItem, name: string) {
      await edit((page) => ({ ...page, files: page.files.map((f) => (f.id === item.id ? { ...f, name } : f)) }));
      await api.patch(`/media/${item.id}`, { name }).catch(() => showToast({ message: 'Couldn’t rename the file. Try again.', tone: 'danger' }));
      await refresh();
    },
    async remove(item: MediaItem) {
      await edit((page) => ({
        ...page,
        files: page.files.filter((f) => f.id !== item.id),
        counts: { ...page.counts, all: page.counts.all - 1, [item.type]: page.counts[item.type] - 1 },
      }));
      const removed = api.delete(`/media/${item.id}`).then(refresh, () => {
        showToast({ message: 'Couldn’t delete the file. Try again.', tone: 'danger' });
        return refresh();
      });
      showToast({
        message: 'File deleted',
        onUndo: () =>
          void removed
            .then(() => api.post(`/media/${item.id}/restore`))
            .catch(() => showToast({ message: 'Couldn’t bring the file back.', tone: 'danger' }))
            .then(refresh),
      });
    },
  };
}

export function fileSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
