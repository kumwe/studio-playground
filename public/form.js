// The host maps the workshop's Studio Model to local controls. The project
// provides data only. It never supplies markup, script or a submission target.
const pageCopy = new Set(['title', 'venue', 'action']);
const inputTypes = new Map([
  ['string', 'text'],
  ['boolean', 'checkbox'],
  ['integer', 'number'],
  ['date', 'date'],
  ['date-time', 'datetime-local'],
]);

function node(tag, className, text) {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
}

// datetime-local accepts wall time only. Keep local samples as authored and
// display RFC 3339 instants in the visitor's time zone.
function localDateTime(value) {
  if (!/(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return value;
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return '';
  return new Date(instant.getTime() - instant.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, -1);
}

function makeControl(field) {
  if (field.cardinality !== 'one' || field.constraints?.validator) return;
  const { authoring, constraints } = field;
  let control;
  if (field.kind === 'boolean' && field.required) {
    // Requiring a checkbox would refuse an explicit "No".
    control = node('select');
    control.add(new Option('Choose an option', ''));
    control.add(new Option('Yes', 'true'));
    control.add(new Option('No', 'false'));
  } else if (field.kind === 'enum' && field.enumValues?.length) {
    control = node('select');
    control.add(new Option('Choose an option', ''));
    for (const item of field.enumValues) {
      control.add(new Option(item.label.defaultMessage || item.value, item.value));
    }
  } else if (field.kind === 'string' && authoring?.control === 'studio.control/multi-line-text') {
    control = node('textarea');
    control.rows = 3;
  } else if (inputTypes.has(field.kind)) {
    control = node('input');
    control.type =
      field.semanticRole === 'workshop.local/email' && field.kind === 'string'
        ? 'email'
        : inputTypes.get(field.kind);
    if (field.kind === 'date-time') control.step = 'any';
    if (field.kind === 'integer') {
      control.step = '1';
      control.min = constraints?.minimum ?? String(Number.MIN_SAFE_INTEGER);
      control.max = constraints?.maximum ?? String(Number.MAX_SAFE_INTEGER);
    }
  } else return;

  if (field.kind === 'string') {
    control.placeholder = authoring?.placeholder?.defaultMessage || '';
    if (constraints?.minLength !== undefined) control.minLength = constraints.minLength;
    if (constraints?.maxLength !== undefined) control.maxLength = constraints.maxLength;
  }
  control.required = field.required;
  // Unnamed controls are never successful HTML form submission members.
  return control;
}

// The workshop form is host-rendered. Project values never reach style APIs.
// Map the same bounded control and button settings as Studio's site renderer.
function styleControl(control, surface) {
  if (!surface) return;
  const { style } = control;
  for (const property of ['color', 'background']) {
    if (/^#[0-9a-f]{6}$/iu.test(surface[property])) style[property] = surface[property];
  }
  if (Number.isInteger(surface.radius)) style.borderRadius = surface.radius + 'px';
  const width = Number.isInteger(surface.borderWidth) ? surface.borderWidth : undefined;
  const line = /^#[0-9a-f]{6}$/iu.test(surface.borderColor) ? surface.borderColor : undefined;
  const border = ['solid', 'dashed', 'dotted'].includes(surface.borderStyle)
    ? surface.borderStyle
    : undefined;
  if (width !== undefined || line || border)
    style.border = (width ?? 1) + 'px ' + (border ?? 'solid') + ' ' + (line ?? 'currentColor');
  if (['none', 'uppercase', 'lowercase', 'capitalize'].includes(surface.transform))
    style.textTransform = surface.transform;
  if (['start', 'center', 'end'].includes(surface.align)) style.textAlign = surface.align;
  if (Number.isFinite(surface.letterSpacing)) style.letterSpacing = surface.letterSpacing + 'px';
  if (Number.isInteger(surface.padding)) style.padding = surface.padding + 'px';
  if (surface.shadow === 'none') style.boxShadow = 'none';
  if (surface.shadow === 'soft') style.boxShadow = '0 4px 16px #0002';
  if (surface.shadow === 'strong') style.boxShadow = '0 10px 32px #0005';
}

export function mountForm(element, project, siteStyle) {
  const { model, entry } = project.state;
  const copy = (key, fallback) =>
    typeof entry.values[key] === 'string' && entry.values[key].trim()
      ? entry.values[key]
      : fallback;
  const root = node('section', 'workshop');
  const invitation = node('div', 'workshop-intro');
  invitation.append(
    node('p', 'workshop-tag', 'Studio workshop'),
    node('h2', '', copy('title', 'Build your first Kumwe page')),
    node('p', 'workshop-venue', copy('venue', 'Windhoek')),
    node(
      'p',
      'workshop-hint',
      'This example host builds a form from Studio’s Model. Add a text field in Model or change the title in Content, then reopen the form to see the change.',
    ),
  );

  const form = node('form', 'workshop-form');
  form.autocomplete = 'off';
  form.noValidate = true;
  form.setAttribute('aria-label', 'Workshop registration');
  const grid = node('div', 'workshop-grid');
  const controls = new Map();
  const omitted = [];
  const blocked = [];
  const fields = model.fields
    .filter(
      (field) => !pageCopy.has(field.id) && !field.authoring?.hidden && !field.authoring?.readOnly,
    )
    .sort((a, b) => (a.authoring?.order ?? Infinity) - (b.authoring?.order ?? Infinity));
  for (const field of fields) {
    const control = makeControl(field);
    const caption = field.label.defaultMessage || field.id;
    if (!control) {
      if (field.required) blocked.push(caption);
      else omitted.push(caption);
      continue;
    }
    controls.set(field, control);
    const label = node('label', 'workshop-field');
    if (field.authoring?.width === 'half') label.classList.add('workshop-half');
    label.append(node('span', '', caption + (field.required ? ' *' : '')), control);
    if (control.type === 'checkbox') label.classList.add('workshop-toggle');
    else styleControl(control, siteStyle?.form);
    grid.append(label);
  }

  const sample = node('button', 'workshop-sample', 'Use sample details');
  sample.type = 'button';
  const check = node('button', 'workshop-check', copy('action', 'Check my registration'));
  check.type = 'submit';
  styleControl(check, siteStyle?.button);
  styleControl(sample, siteStyle?.button);
  const feedback = node('p', 'workshop-status');
  feedback.setAttribute('role', 'status');
  const actions = node('div', 'workshop-actions');
  actions.append(check, sample);
  form.append(
    node('h3', '', 'Try the registration form'),
    node(
      'p',
      'workshop-note',
      'Local demo · Use sample details only. Nothing is sent or saved. * Required',
    ),
    grid,
    actions,
    feedback,
  );
  if (omitted.length) {
    form.append(
      node('p', 'workshop-note', 'Optional fields omitted from this demo — ' + omitted.join(', ')),
    );
  }
  if (blocked.length) {
    form.append(
      node(
        'p',
        'workshop-note',
        'Check unavailable. This demo cannot validate these required fields — ' +
          blocked.join(', '),
      ),
    );
    check.disabled = true;
  }

  function clearFeedback() {
    feedback.textContent = '';
    delete feedback.dataset.state;
    for (const control of controls.values()) {
      control.removeAttribute('aria-invalid');
      control.setCustomValidity('');
    }
  }
  form.addEventListener('input', clearFeedback);
  sample.addEventListener('click', () => {
    clearFeedback();
    for (const [field, control] of controls) {
      const value = entry.values[field.id];
      if (control.type === 'checkbox') control.checked = value === true;
      else if (field.kind === 'boolean')
        control.value = typeof value === 'boolean' ? String(value) : '';
      else if (field.kind === 'date-time' && typeof value === 'string')
        control.value = localDateTime(value);
      else
        control.value = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
    }
    feedback.textContent = 'Sample values loaded from Content.';
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (check.disabled) return;
    clearFeedback();
    for (const [field, control] of controls) {
      if (field.kind === 'string') {
        const value = control.value.trim();
        if (field.required && !value) control.setCustomValidity('Complete this field.');
        else if (value && value.length < control.minLength)
          control.setCustomValidity('Enter at least ' + control.minLength + ' characters.');
        else if (control.maxLength >= 0 && value.length > control.maxLength)
          control.setCustomValidity('Enter at most ' + control.maxLength + ' characters.');
      }
      if (!control.validity.valid) {
        control.setAttribute('aria-invalid', 'true');
        feedback.dataset.state = 'error';
        feedback.textContent =
          (field.label.defaultMessage || field.id) + ' — ' + control.validationMessage;
        control.focus();
        return;
      }
    }
    form.reset();
    feedback.dataset.state = 'success';
    feedback.textContent = 'Registration check passed. The form was cleared. No booking was made.';
  });

  root.append(invitation, form);
  element.replaceChildren(root);
}
