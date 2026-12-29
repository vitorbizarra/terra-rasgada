import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('page', () => {
  const html = readFileSync('index.html', 'utf8');
  const content = (name: string): string => new RegExp(`(?:name|property)="${name}" content="([^"]*)"`).exec(html)?.[1] ?? '';

  it('tells search engines and social networks what it is', () => {
    expect(/<title>([^<]*)/.exec(html)![1]!.length).toBeLessThanOrEqual(60);
    expect(content('description').length).toBeGreaterThan(70);
    expect(content('description').length).toBeLessThanOrEqual(200);
    expect(content('og:description')).toBe(content('description'));
    const site = content('og:url');
    expect(html).toContain(`<link rel="canonical" href="${site}" />`);
    expect(content('og:image')).toBe(`${site}banner.jpg`);
    // JPEG: the size comes after the mark of the frame.
    const image = readFileSync('public/banner.jpg');
    const frame = image.indexOf(Buffer.from([0xff, 0xc0, 0x00, 0x11]));
    expect([image.readUInt16BE(frame + 7), image.readUInt16BE(frame + 5)].map(String)).toEqual([content('og:image:width'), content('og:image:height')]);
    expect(JSON.parse(/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]!)).toMatchObject({ '@type': 'VideoGame', url: site });
  });

  it('installs on a phone, lying down', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { orientation: string; icons: { src: string }[] };
    expect(manifest.orientation).toBe('landscape');
    for (const { src } of manifest.icons) expect(readFileSync(`public/${src}`).length).toBeGreaterThan(500);
  });
});
