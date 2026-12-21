import { useRef, useState } from 'react';
import { FileCode } from 'lucide-react';
import DropArea from '@/components/media/DropArea';
import { Button, Textarea } from '@/components/ui';
import { showToast } from '@/lib/toast';
import { CodeError, importCode, type Imported } from './parse';

type Parse<T> = (text: string, onPhoto: (done: number, total: number) => void) => Promise<T>;

export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast({ message: done });
  } catch {
    showToast({ message: 'Your browser didn’t allow copying. Select the text and copy it yourself.', tone: 'danger' });
  }
}

/** Paste or drop a page's code. `onImport` gets it cleaned and checked by `parse` (a landing page's, unless given). */
export default function CodeInput<T = Imported>({
  action,
  disabled,
  parse = importCode as unknown as Parse<T>,
  saving = 'Saving the page',
  onImport,
}: {
  action: string;
  disabled?: string;
  parse?: Parse<T>;
  saving?: string;
  onImport: (page: T) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; ask: string } | null>(null);

  async function run(text: string) {
    if (busy) return;
    setError(null);
    setBusy('Checking the code');
    try {
      const page = await parse(text, (done, total) => setBusy(`Saving picture ${done + 1} of ${total}`));
      setBusy(saving);
      await onImport(page);
    } catch (err: any) {
      if (!(err instanceof CodeError)) console.error(err);
      setError({
        message: err?.response?.data?.message ?? (err?.isAxiosError ? 'Couldn’t save the page. Check your connection and try again.' : err.message),
        ask: err instanceof CodeError ? err.ask : '',
      });
    } finally {
      setBusy(null);
    }
  }

  async function open(file: File | undefined) {
    if (!file) return;
    if (!/\.(html?|txt)$/i.test(file.name)) {
      setError({ message: 'Choose one .html file. For a .zip, ask the AI for the page as one HTML file.', ask: '' });
      return;
    }
    setError(null);
    setCode(await file.text());
  }

  return (
    <DropArea onFiles={([file]) => void open(file)}>
      <Textarea
        rows={9}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        spellCheck={false}
        aria-label="Page code"
        placeholder={'Paste the code here, or drop the .html file\n\n<!DOCTYPE html>\n<html lang="bn">\n…'}
        className="block font-mono text-xs leading-relaxed"
      />
      {error ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-danger-subtle px-4 py-3 text-sm text-danger">
          <span className="min-w-0 flex-1 break-words">{error.message}</span>
          {error.ask ? (
            <Button size="sm" onClick={() => void copyText(error.ask, 'Copied. Paste it to the AI.')}>
              Copy message for AI
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={!code.trim() || !!busy || !!disabled} onClick={() => void run(code)}>
          {busy ?? action}
        </Button>
        <Button disabled={!!busy} onClick={() => inputRef.current?.click()}>
          <FileCode size={15} aria-hidden />
          Choose file
        </Button>
        {disabled && code.trim() ? <span className="text-sm text-ink-secondary">{disabled}</span> : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".html,.htm,.txt"
        className="hidden"
        onChange={(e) => {
          void open(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </DropArea>
  );
}
