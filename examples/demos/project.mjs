// These helpers build ordinary Studio snapshots at build time. The release parser
// in sample.mjs validates and serializes them before they reach the browser.
export function project(template, { name, fields, roots }) {
  const snapshot = structuredClone(template);
  const { blueprint, model, entry } = snapshot.state;
  snapshot.target.label.defaultMessage = name;
  blueprint.label.defaultMessage = name;
  blueprint.roots = roots;
  model.label.defaultMessage = name + ' content';
  entry.values = {};
  model.fields = Object.entries(fields).map(([id, [label, value, options = {}]], order) => {
    if (value !== undefined) entry.values[id] = value;
    const kind = options.kind ?? (value?.type === 'doc' ? 'rich-text' : 'string');
    const control =
      kind === 'rich-text' ? 'studio.control/rich-text' : 'studio.control/single-line-text';
    return {
      cardinality: 'one',
      localized: false,
      required: false,
      ...options,
      id,
      kind,
      label: { key: 'studio.local/' + id, defaultMessage: label },
      authoring: { control, ...options.authoring, order },
    };
  });
  snapshot.state.dirty = [];
  snapshot.state.diagnostics = [];

  // A syntactically valid Entry binding can still name an absent field.
  const pending = [...roots];
  while (pending.length) {
    const node = pending.pop();
    for (const { source } of Object.values(node.bindings)) {
      if (source.kind === 'entry-field' && !Object.hasOwn(fields, source.fieldPath[0])) {
        throw new Error('Missing Entry field for ' + node.id);
      }
    }
    for (const children of Object.values(node.slots)) pending.push(...children);
  }
  return snapshot;
}

export function field(id) {
  return { kind: 'entry-field', fieldPath: [id] };
}

// Static ports remain directly editable in the Blueprint inspector. Only
// explicit field() references depend on the current Entry.
export function block(id, type, values = {}, properties = {}, slots = {}) {
  const bindings = {};
  for (const [port, value] of Object.entries(values)) {
    const source = value?.kind === 'entry-field' ? value : { kind: 'static-value', value };
    bindings[port] = { source, onError: 'error', onNull: 'empty', transforms: [] };
  }
  return {
    id,
    type: 'studio.core/' + type,
    version: '1.0.0',
    authoring: { mode: Object.keys(slots).length ? 'structural' : 'content' },
    bindings,
    properties,
    slots,
  };
}

export function section(id, children, props = {}) {
  return block(id, 'section', {}, props, { content: children });
}

export function stack(id, children, props = {}) {
  return block(id, 'stack', {}, { direction: 'block', ...props }, { items: children });
}

function responsive(id, type, count, children, props) {
  const node = block(
    id,
    type,
    {},
    { collapse: 'stack', columns: 1, ...props },
    { items: children },
  );
  node.responsive = { columns: { medium: Math.min(2, count), expanded: count } };
  return node;
}

export function columns(id, count, children, props) {
  return responsive(id, 'columns', count, children, props);
}

export function grid(id, count, children, props) {
  return responsive(id, 'grid', count, children, props);
}

export function heading(id, content, level = 2) {
  return block(id, 'heading', { text: content }, { level });
}

export function rich(content) {
  return {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: content }] }],
  };
}

export function text(id, content) {
  return block(id, 'rich-text', { content: typeof content === 'string' ? rich(content) : content });
}

// Store only the asset identity and its use. The host owns the delivery URL.
export function media(assetId, altText) {
  return {
    contractVersion: '0.1-draft',
    kind: 'media-reference',
    assetId,
    usage: 'studio.media/content',
    accessibility: altText ? { mode: 'informative', altText } : { mode: 'decorative' },
  };
}

export function image(id, assetId, altText, props = {}) {
  return block(
    id,
    'image',
    { asset: media(assetId, altText) },
    { fit: 'contain', loading: 'lazy', ...props },
  );
}

export function button(id, content, href, appearance = 'primary') {
  return block(id, 'call-to-action', { label: content }, { appearance, href });
}

export function badge(id, content, tone = 'information') {
  return block(id, 'badge', { label: content }, { tone, appearance: 'soft' });
}
