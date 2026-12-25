/**
 * Commissioned art. A picture in art/custom/ is used instead of the drawing of the same name in art/drawn/,
 * at the same size on screen, whatever its own size is. See art/README.md.
 */
const files = import.meta.glob<string>('../../art/custom/*.{png,webp,jpg,svg}', { eager: true, query: '?url', import: 'default' });
export const CUSTOM = new Map<string, HTMLImageElement>();

/** Has to finish before the first texture is made. A picture that fails to load leaves the old drawing in place. */
export async function loadCustom(): Promise<void> {
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    const name = path.split('/').pop()!.replace(/\.\w+$/, ''), img = new Image();
    img.src = url;
    try { await img.decode(); CUSTOM.set(name, img); } catch { console.warn(`Could not load art/custom/${name}`); }
  }));
}
