import {
  badge,
  block,
  button,
  columns,
  field,
  grid,
  heading,
  image,
  project,
  rich,
  section,
  stack,
  text,
} from './project.mjs';

// Adapted from kumwe/website at 0033769ee8c9c257083a9ebafdef361807f9103b,
// src/pages/index.astro and src/i18n/en-GB.ts. The lead image is the homepage's
// connected-design illustration, so authors can move it like any other image.
const website = 'https://www.kumwe.net';
const github = 'https://github.com/kumwe';

// Use real Studio icons so the picker, duplication and export share one value.
const symbols = { core: 'card-boxes', studio: 'card-cube', extension: 'card-puzzle', clients: 'card-code' };

function product(id, title, summary, action, path) {
  return block(
    'home-product-' + id,
    'card',
    { title, summary: rich(summary) },
    { appearance: 'bordered' },
    {
      actions: [
        block('home-icon-' + id, 'icon', {}, { decorative: true, name: symbols[id] }),
        button('home-link-' + id, action, website + path, 'link'),
      ],
    },
  );
}

function principle(id, label, title, description) {
  return stack('home-principle-' + id, [
    badge('home-tag-' + id, label),
    heading('home-heading-' + id, title, 3),
    text('home-description-' + id, description),
  ]);
}

function repositories() {
  const names = ['app', 'studio', 'extension-sdk', 'conversion', 'producer', 'dart-sdk'];
  return block(
    'home-repositories',
    'navigation',
    { label: 'Featured Kumwe repositories' },
    { presentation: 'nav' },
    {
      items: names.map((name) =>
        block(
          'home-repo-' + name,
          'navigation-item',
          { label: 'kumwe/' + name },
          { href: github + '/' + name, current: false },
          { children: [] },
        ),
      ),
    },
  );
}

export function home(template) {
  return project(template, {
    name: 'Kumwe homepage',
    fields: {
      title: ['Page title', 'Publish your world. Run your business. Extend everything.'],
      summary: [
        'Introduction',
        rich(
          'A secure, extensible CMS and application platform for content, business data, workflows, integrations and digital experiences.',
        ),
      ],
      action: ['Main button label', 'Explore the platform'],
      products: ['Product heading', 'Built to move together.'],
      principles: ['Platform heading', 'Content and operations, connected by design.'],
      extensions: ['Extensions heading', 'Add capability without breaking the core.'],
      development: ['Development heading', 'Follow development on GitHub.'],
      closing: ['Closing heading', 'Start with the working platform.'],
    },
    roots: [
      section('home-hero', [
        columns('home-hero-split', 2, [
          stack('home-hero-copy', [
            badge('home-eyebrow', 'ONE CORE · EVERY SURFACE'),
            heading('home-title', field('title'), 1),
            text('home-summary', field('summary')),
            grid('home-actions', 2, [
              button('home-explore', field('action'), website + '/platform/'),
              button('home-github', 'View on GitHub', github, 'secondary'),
            ]),
            block('home-trust', 'label', { text: 'Open source · Apache 2.0' }, { tone: 'success' }),
          ]),
          image(
            'home-hero-image',
            'home-connected-design',
            'The Kumwe meerkat engineer connects content, business operations and delivery services from one command core.',
            { loading: 'eager' },
          ),
        ]),
      ]),
      section('home-products', [
        heading('home-products-title', field('products')),
        grid('home-product-grid', 4, [
          product(
            'core',
            'App Core',
            'The secure foundation for content, data and workflows.',
            'Explore App Core',
            '/platform/',
          ),
          product(
            'studio',
            'Studio',
            'Edit content and arrange blocks inside Kumwe App.',
            'Explore Studio',
            '/studio/',
          ),
          product(
            'extension',
            'Extension SDK',
            'Build powerful extensions that integrate seamlessly.',
            'Explore extensions',
            '/extensions/',
          ),
          product(
            'clients',
            'Dart SDK + Clients',
            'Dart SDK in development. Native clients planned.',
            'Explore clients',
            '/clients/',
          ),
        ]),
      ]),
      section('home-principles', [
        badge('home-rules', 'ONE SET OF RULES'),
        heading('home-principles-title', field('principles')),
        text(
          'home-principles-intro',
          'Editors and business teams work in one application. Shared services apply policies, validate changes and record who did what.',
        ),
        grid('home-principle-grid', 3, [
          principle(
            'content',
            '01 · CONTENT',
            'Publish with structure',
            'Manage pages, media, navigation, revisions and governed publishing workflows from a graphical administrator.',
          ),
          principle(
            'business',
            '02 · BUSINESS',
            'Model real operations',
            'Declare typed entities, relationships, views, actions, approvals and reports without forcing business records into page content.',
          ),
          principle(
            'delivery',
            '03 · DELIVERY',
            'Reach every surface',
            'Reuse authorised behaviour across administrator, portal, REST and OpenAPI, CLI, MCP, workers and schedules.',
          ),
        ]),
      ]),
      section('home-extensions', [
        columns('home-workshop', 2, [
          image(
            'home-workshop-image',
            'home-extensible-workshop',
            'The Kumwe meerkat installs a capability module while the protected platform core stays intact.',
          ),
          stack('home-workshop-copy', [
            badge('home-contract', 'EXTENSIBLE BY CONTRACT'),
            heading('home-extensions-title', field('extensions')),
            text(
              'home-workshop-intro',
              'Use the Extension SDK to declare what your extension adds. Kumwe checks package signatures, compatibility and ownership before it activates contributions.',
            ),
            text(
              'home-workshop-note',
              'The package directory links to the contracts behind content, business records and delivery.',
            ),
            grid('home-workshop-actions', 2, [
              button('home-extend', 'Explore extensions', website + '/extensions/'),
              button('home-packages', 'Browse packages', website + '/packages/', 'secondary'),
            ]),
          ]),
        ]),
      ]),
      section('home-development', [
        columns('home-open', 2, [
          stack('home-open-copy', [
            badge('home-evidence', 'BUILT IN THE OPEN'),
            heading('home-development-title', field('development')),
            text(
              'home-open-intro',
              'The App v2 release candidate includes Studio for content authoring. Explore the source, review releases and follow work on the Dart SDK and planned native clients.',
            ),
            repositories(),
          ]),
          image(
            'home-open-image',
            'home-public-evidence',
            'The Kumwe meerkat inspects public engineering work at different stages of development.',
          ),
        ]),
      ]),
      section('home-closing', [
        columns('home-mission', 2, [
          image(
            'home-mission-image',
            'home-working-platform-cta',
            'The Kumwe meerkat pilots a spacecraft towards its destination.',
          ),
          stack('home-mission-copy', [
            badge('home-ready', 'MISSION READY'),
            heading('home-closing-title', field('closing')),
            text(
              'home-mission-intro',
              'Run the full App demonstration, inspect the architecture and join the work from the public repository.',
            ),
            button('home-app', 'Open Kumwe App', github + '/app'),
          ]),
        ]),
      ]),
    ],
  });
}
