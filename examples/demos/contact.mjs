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

const label = (id, defaultMessage) => ({ key: 'workshop.local/' + id, defaultMessage });

// The first three fields supply shared page copy. The playground's host form
// maps the other visible fields to controls. Entry values are fictional examples.
export function contact(template) {
  return project(template, {
    name: 'Studio workshop',
    fields: {
      title: [
        'Workshop title',
        'Build your first Kumwe page',
        { semanticRole: 'workshop.local/title' },
      ],
      venue: ['Session details', 'Windhoek · 60 minutes · Hands-on workshop'],
      action: ['Button text', 'Check my registration'],
      'full-name': [
        'Full name',
        'Maya Jacobs',
        {
          required: true,
          authoring: { width: 'half', placeholder: label('name-hint', 'Maya Jacobs') },
          constraints: { minLength: 2, maxLength: 100 },
        },
      ],
      email: [
        'Email address',
        'maya@example.com',
        {
          required: true,
          semanticRole: 'workshop.local/email',
          authoring: { width: 'half', placeholder: label('email-hint', 'maya@example.com') },
          constraints: { maxLength: 254 },
        },
      ],
      topic: [
        'Workshop focus',
        'layout',
        {
          kind: 'enum',
          required: true,
          enumValues: [
            { value: 'layout', label: label('layout', 'Page layout') },
            { value: 'content', label: label('content', 'Content and bindings') },
            { value: 'integration', label: label('integration', 'Integrating Studio') },
          ],
          authoring: { width: 'half', control: 'studio.control/select' },
        },
      ],
      seats: [
        'Places (1–6)',
        1,
        {
          kind: 'integer',
          required: true,
          constraints: { minimum: '1', maximum: '6' },
          authoring: { width: 'half', control: 'studio.control/integer' },
        },
      ],
      question: [
        'A question for the workshop',
        'How can I reuse a layout with new content?',
        {
          authoring: {
            control: 'studio.control/multi-line-text',
            placeholder: label('question-hint', 'What would you like to learn?'),
          },
          constraints: { maxLength: 300 },
        },
      ],
    },
    roots: [
      section('workshop', [
        columns('invitation', 2, [
          stack('event', [
            badge('category', 'Studio workshop'),
            heading('headline', field('title'), 1),
            block('details', 'label', { text: field('venue') }, { tone: 'success' }),
            text(
              'intro',
              'Turn a blank canvas into a page with your own words, images and layout. Bring a laptop and an idea for a page.',
            ),
            button('registration', field('action'), '#visitor-form'),
          ]),
          image(
            'workshop-art',
            'clients-contract-first-hero',
            'The Kumwe meerkat connecting four devices in the workshop.',
          ),
        ]),
      ]),
      section('agenda', [
        stack('agenda-content', [
          heading('agenda-title', 'What you’ll build'),
          grid('steps', 3, [
            block(
              'outline',
              'card',
              {
                title: '01 · Arrange the page',
                summary: rich(
                  'Start with a heading and image. Move each block and compare the phone and desktop layouts.',
                ),
              },
              { appearance: 'bordered' },
            ),
            block(
              'bind',
              'card',
              {
                title: '02 · Connect your content',
                summary: rich(
                  'Add a field to the Model. Bind it to a block, then change its value in Content.',
                ),
              },
              { appearance: 'bordered' },
            ),
            block(
              'preview',
              'card',
              {
                title: '03 · Test the result',
                summary: rich(
                  'Open the local preview, check the form and download your project to reuse the layout.',
                ),
              },
              { appearance: 'bordered' },
            ),
          ]),
        ]),
      ]),
      section('workshop-resources', [
        columns('explore', 2, [
          image(
            'routes',
            'clients-shaping-direction-cta',
            'The Kumwe meerkat pointing out possible routes.',
          ),
          stack('questions', [
            heading('questions-title', 'Bring a question'),
            block(
              'attendee',
              'callout',
              {
                title: field('full-name'),
                content: rich(
                  'Sample attendee · Change the name in Content to personalise this card.',
                ),
              },
              { tone: 'information' },
            ),
            block('question', 'article', { title: field('question') }),
            block(
              'resources',
              'search',
              { label: 'Search workshop notes', placeholder: 'Try “layout”' },
              { action: '', 'query-parameter': 'q' },
            ),
          ]),
        ]),
      ]),
    ],
  });
}
