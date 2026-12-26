// drop a file in art/custom/ with the same name as a texture and it gets used instead
const files = import.meta.glob<string>('../../art/custom/*.{png,webp,jpg,svg}', { eager: true, query: '?url', import: 'default' });
export const CUSTOM = new Map<string, HTMLImageElement>();

// has to be done before any textures are made
export async function loadCustom(): Promise<void> {
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    const name = path.split('/').pop()!.replace(/\.\w+$/, ''), img = new Image();
    img.src = url;
    try { await img.decode(); CUSTOM.set(name, img); } catch { console.warn(`Could not load art/custom/${name}`); }
  }));
}
