// Handles the login and register pages.
(function () {
  'use strict';
  if (API.token()) { window.location.href = '/dashboard'; return; }

  const errorBox = document.getElementById('formError');
  const showError = (msg) => { errorBox.textContent = msg; errorBox.classList.remove('d-none'); };

  async function submit(form, url, getBody) {
    errorBox.classList.add('d-none');
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const body = getBody();
      if (!body) { btn.disabled = false; return; }
      const data = await API.request(url, { method: 'POST', body });
      localStorage.setItem(API.KEY, data.token);
      window.location.href = '/dashboard';
    } catch (err) {
      showError(err.message);
      btn.disabled = false;
    }
  }

  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submit(loginForm, '/api/auth/login', () => ({
        email: loginForm.email.value.trim(),
        password: loginForm.password.value,
      }));
    });
  }

  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submit(registerForm, '/api/auth/register', () => {
        if (registerForm.password.value !== registerForm.confirm.value) {
          showError('Passwords do not match');
          return null;
        }
        return {
          name: registerForm.name.value.trim(),
          email: registerForm.email.value.trim(),
          password: registerForm.password.value,
        };
      });
    });
  }
})();
