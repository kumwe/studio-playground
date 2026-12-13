import {
  badge,
  block,
  button,
  columns,
  field,
  heading,
  image,
  media,
  project,
  rich,
  section,
  stack,
  text,
} from './project.mjs';

// Adapted from kumwe/website's English Studio page and its six original mascot scenes.
// Keep each illustration alongside the copy stack so either can move independently.
const repository = 'https://github.com/kumwe/studio';
const guide = 'https://github.com/kumwe/app/blob/master/docs/studio-composition-authoring.md';

const stories = [
  {
    id: 'start',
    label: 'IN KUMWE APP',
    title: 'Start blank or reuse a content type.',
    description:
      'Choose New in Content. Start with a blank canvas or pick a type available to you. When you edit an existing item, Studio opens with its saved values and layout.',
    asset: 'studio-one-workspace',
    alt: 'The meerkat editing one resource with its fields, layout and revision context in one workspace.',
  },
  {
    id: 'edit',
    label: 'EDIT',
    title: 'Arrange blocks and fill in the details.',
    description:
      'Define fields in Model, enter values in Content and arrange blocks on the canvas. You can insert blocks with the keyboard and expand the editor without leaving the item.',
    asset: 'studio-connected-primitives',
    alt: 'The meerkat linking secure authoring primitives around a central canvas.',
  },
  {
    id: 'save',
    label: 'SAVE',
    title: 'Choose what to reuse.',
    description:
      'Save item keeps a custom layout with that item. Other items using the same type keep their layouts. To share the design, choose Save as new type or Save new type version. The reusable design excludes the item’s values.',
    note: 'Check the confirmation before saving a layout change on a published item. The new layout goes live when you save.',
    asset: 'studio-open-gap',
    alt: 'The meerkat carrying the bridge component needed to connect two stable authoring decks.',
  },
  {
    id: 'preview',
    label: 'PREVIEW AND DELIVERY',
    title: 'Check the saved revision.',
    description:
      'The playground previews your draft locally. In Kumwe App, preview shows the saved revision. App checks permissions and manages publication, while Producer validates Studio compositions and renders them in PHP.',
    asset: 'studio-authority-boundary',
    alt: 'The meerkat operating a presentation surface connected to guarded application services.',
  },
];

function story({ id, label, title, description, asset, alt, note }, index) {
  const key = 'studio-' + id;
  const illustration = image(key + '-art', asset, alt);
  const body = [
    badge(key + '-label', '0' + (index + 1) + ' · ' + label),
    heading(key + '-title', title),
    text(key + '-body', description),
  ];
  if (note) {
    body.push(
      block(
        key + '-note',
        'callout',
        { title: 'Published items', content: rich(note) },
        { tone: 'warning' },
      ),
    );
  }
  const copy = stack(key + '-copy', body);
  return section(key, [
    columns(key + '-columns', 2, index % 2 ? [copy, illustration] : [illustration, copy]),
  ]);
}

export function studio(template) {
  return project(template, {
    name: 'Kumwe Studio',
    fields: {
      title: ['Page title', 'Author in context. Stay with the work.'],
      summary: [
        'Introduction',
        rich(
          'Open Content to change this headline. In Blueprint, move the illustration to the left. Start PHP preview to see your edits before you save.',
        ),
      ],
      action: ['Primary button', 'View Studio source'],
      status: ['Release status', 'Studio beta · Integrated in App v2'],
      closing: ['Closing headline', 'Explore the Studio beta.'],
    },
    roots: [
      section('studio-hero', [
        columns('studio-hero-columns', 2, [
          stack('studio-hero-copy', [
            badge('studio-eyebrow', 'CONTEXTUAL AUTHORING'),
            heading('studio-title', field('title'), 1),
            text('studio-intro', field('summary')),
            columns('studio-actions', 2, [
              button('studio-source', field('action'), repository),
              button('studio-guide', 'Read the App guide', guide, 'secondary'),
            ]),
            block('studio-status', 'label', { text: field('status') }, { tone: 'success' }),
          ]),
          image(
            'studio-hero-art',
            'studio-contextual-authoring-hero',
            'The Kumwe meerkat arranging contextual content and layout blocks in a spacecraft design studio.',
            { loading: 'eager' },
          ),
        ]),
      ]),
      ...stories.map(story),
      block(
        'studio-closing',
        'cover',
        { background: media('studio-public-journey-cta', '') },
        { alignment: 'end', overlay: 'strong' },
        {
          content: [
            stack('studio-closing-copy', [
              badge('studio-closing-label', 'NEXT TRANSMISSION'),
              heading('studio-closing-title', field('closing')),
              text(
                'studio-closing-body',
                'The App authoring guide covers supported controls and current limitations. The Studio repository contains the editor, examples and integration contracts.',
              ),
              button('studio-github', 'Explore Studio on GitHub', repository),
            ]),
          ],
        },
      ),
    ],
  });
}
