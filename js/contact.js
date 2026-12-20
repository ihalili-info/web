// Contact form. data-endpoint on the <form> is the URL that accepts enquiries (POST, URL-encoded fields).
// While it is empty the form validates but tells the visitor plainly that nothing was sent.
document.querySelectorAll('form[data-endpoint]').forEach((form) => {
  const help = form.querySelector('.help');
  const button = form.querySelector('button[type="submit"]');
  const fields = [...form.querySelectorAll('input[required], textarea[required]')];
  const messages = {
    name: 'Add your name so we know who is writing.',
    email: 'Write your email as name@example.com so we can reply.',
    message: 'Add a line or two about what you need.',
  };
  const isValid = (field) => field.checkValidity() && field.value.trim() !== '';

  fields.forEach((field) => field.addEventListener('input', () => {
    if (field.getAttribute('aria-invalid') === 'true' && isValid(field)) {
      field.removeAttribute('aria-invalid');
      help.textContent = '';
    }
  }));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const invalid = fields.filter((field) => !isValid(field));
    fields.forEach((field) => field.toggleAttribute('aria-invalid', false));
    invalid.forEach((field) => field.setAttribute('aria-invalid', 'true'));
    if (invalid.length) {
      help.textContent = messages[invalid[0].name];
      invalid[0].focus();
      return;
    }
    if (!form.dataset.endpoint) {
      help.textContent = 'Nothing was sent: this form is not connected yet.';
      return;
    }
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    help.textContent = 'Sending…';
    try {
      const response = await fetch(form.dataset.endpoint, { method: 'POST', body: new URLSearchParams(new FormData(form)) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      form.reset();
      help.textContent = 'Your message was received. We will reply by email.';
    } catch {
      help.textContent = 'That did not go through. Try again in a minute.';
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
});

// "Ask about…" links preselect the matching topic before the page jumps to the form.
document.querySelectorAll('a[data-topic]').forEach((link) => link.addEventListener('click', () => {
  document.querySelector('#topic').value = link.dataset.topic;
}));

// Close the phone menu once a link in it is used.
document.querySelectorAll('.menu a').forEach((link) => link.addEventListener('click', () => {
  link.closest('details').open = false;
}));
