// Only the checked-in Kumwe catalogue is a media source. Studio stores a small
// reference in the project and asks the host separately for the delivery URL.
export function createControls(StudioAuthoringControlRegistry, media) {
  const assets = new Map();
  for (const [id, { width, height, altText, byteSize, revision }] of Object.entries(media)) {
    assets.set(id, {
      id,
      revision,
      contractVersion: '0.1-draft',
      kind: 'media-asset',
      state: 'ready',
      mediaKind: 'image',
      mediaType: 'image/webp',
      byteSize,
      filename: id + '.webp',
      metadata: { width, height, altText },
    });
  }

  const provider = {
    async get(id, signal) {
      signal?.throwIfAborted();
      return assets.get(id) ?? null;
    },
    async list({ search = '', limit, cursor, mediaTypes }, signal) {
      signal?.throwIfAborted();
      if (mediaTypes && !mediaTypes.includes('image/webp')) return { assets: [] };
      const terms = search.toLowerCase().trim().split(/\s+/u);
      const results = [...assets.values()].filter(({ filename, metadata }) => {
        const subject = (filename + ' ' + metadata.altText).toLowerCase();
        return terms.every((word) => subject.includes(word));
      });
      const offset = Number(cursor ?? 0);
      const end = offset + limit;
      const page = { assets: results.slice(offset, end) };
      if (end < results.length) page.nextCursor = String(end);
      return page;
    },
    async upload() {
      throw new Error('The playground uses the bundled Kumwe illustrations only.');
    },
  };

  return new StudioAuthoringControlRegistry({
    strictContentSecurityPolicy: true,
    media: { provider, uploadsEnabled: false },
  });
}

// Add thumbnails to Studio's native picker. The labels remain accessible if
// the host's stylesheet is absent or a later Studio release changes its markup.
export function mediaStyles(media) {
  const gallery = '.studio-media-control [aria-label="Media library"]';
  const css = [
    `
    ${gallery} {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(7rem, 100%), 1fr));
      gap: .45rem;
    }
    ${gallery} > :not([aria-label^="Select "]) { grid-column: 1/-1; }
    ${gallery}::before {
      content: 'Search Kumwe illustrations or leave the field empty to see all.';
      font-size: .84rem;
      grid-column: 1/-1;
    }
    ${gallery} > button[aria-label^="Select "] {
      display: grid;
      align-content: start;
      gap: .35rem;
      min-inline-size: 0;
      padding: .3rem;
      overflow-wrap: anywhere;
      white-space: normal;
      font-size: .78rem;
    }
    ${gallery} > button[aria-label^="Select "]::before,
    .studio-media-control [data-media-asset]::before {
      content: '';
      display: block;
      aspect-ratio: 3/2;
      background: #111a31 var(--kumwe-thumbnail) center / contain no-repeat;
      border-radius: .25rem;
    }
    .studio-media-control [data-media-asset]::before {
      max-block-size: 10rem;
      margin: 0 auto .4rem;
      max-inline-size: 100%;
    }
    ${gallery} > input[type=file]:disabled { display: none; }
    .studio-media-control :is(input, button, select) { min-inline-size: 0; }
    .studio-media-control p { overflow-wrap: anywhere; }
  `,
  ];
  // Generate rules from build-time identity and local filenames only. Never
  // interpolate an asset ID, path or alternative text from an imported draft.
  for (const [id, { src }] of Object.entries(media)) {
    if (!/^[a-z0-9-]+$/u.test(id) || !/^\/(?:[\w-]+\/)*brand\/[a-z0-9-]+\.webp$/u.test(src))
      continue;
    css.push(
      `${gallery} > button[aria-label="Select ${id}.webp (image)"],.studio-media-control [data-media-asset="${id}"]{--kumwe-thumbnail:url("${src}")}`,
    );
  }
  return css.join('\n');
}
