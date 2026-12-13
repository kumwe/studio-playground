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

function makeControl(field) {
  if (field.cardinality !== 'one' || field.constraints?.validator) return;
  const { authoring, constraints } = field;
  let control;
  if (field.kind === 'enum' && field.enumValues?.length) {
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

export function mountForm(element, project) {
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
  const unsupported = [];
  const fields = model.fields
    .filter(
      (field) => !pageCopy.has(field.id) && !field.authoring?.hidden && !field.authoring?.readOnly,
    )
    .sort((a, b) => (a.authoring?.order ?? Infinity) - (b.authoring?.order ?? Infinity));
  for (const field of fields) {
    const control = makeControl(field);
    const caption = field.label.defaultMessage || field.id;
    if (!control) {
      unsupported.push(caption);
      continue;
    }
    controls.set(field, control);
    const label = node('label', 'workshop-field');
    if (field.authoring?.width === 'half') label.classList.add('workshop-half');
    label.append(node('span', '', caption + (field.required ? ' *' : '')), control);
    if (field.kind === 'boolean') label.classList.add('workshop-toggle');
    grid.append(label);
  }

  const sample = node('button', 'workshop-sample', 'Use sample details');
  sample.type = 'button';
  const check = node('button', 'workshop-check', copy('action', 'Check my registration'));
  check.type = 'submit';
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
  if (unsupported.length) {
    form.append(
      node(
        'p',
        'workshop-note',
        'This demo cannot validate these fields yet — ' + unsupported.join(', '),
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
      if (field.kind === 'boolean') control.checked = value === true;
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
