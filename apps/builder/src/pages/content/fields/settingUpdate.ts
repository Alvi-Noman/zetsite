/** A setting's new value, or a function that works it out from the current one. */
export type SettingUpdate = unknown | ((current: unknown) => unknown);

export function applySetting(update: SettingUpdate, current: unknown): unknown {
  return typeof update === 'function' ? update(current) : update;
}

/**
 * Settings with one of them changed. Columns show an icon or a picture, an
 * icon by default, so adding a picture also switches to it. Otherwise the
 * upload is saved but never appears on the page.
 */
export function withSetting(settings: Record<string, unknown>, key: string, update: SettingUpdate): Record<string, unknown> {
  const value = applySetting(update, settings[key]);
  const next = { ...settings, [key]: value };
  if (key === 'imageUrl' && value && 'mediaType' in settings) next.mediaType = 'image';
  return next;
}
