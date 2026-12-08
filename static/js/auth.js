'use strict';
/* =====================================================================
   Codex Monstrorum — Lab 3: login and sign-up forms
   ---------------------------------------------------------------------
   Events used:
   - submit : check the whole form (login compares with DEMO_USERS below)
   - blur   : check the username format when the field loses focus
   - input  : hide an error while typing; compare the two passwords live
   All messages are written into the page — no reload, no alert().
   ===================================================================== */

// Accounts known to the script (no server yet — it appears in Lab 5)
const DEMO_USERS = [
  { username: 'artem', password: 'dragon123', displayName: 'Artem' },
  { username: 'dm_olena', password: 'owlbear42', displayName: 'Olena' },
];

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

/* ---------- Helpers that change the page ---------- */

// Finds (or creates once) the <p class="field-error"> that belongs to an input
function getErrorElement(input) {
  const id = `${input.id}-error`;
  let error = document.getElementById(id);
  if (!error) {
    error = document.createElement('p');
    error.id = id;
    error.className = 'field-error';
    input.closest('.field').append(error);
    const described = input.getAttribute('aria-describedby');
    input.setAttribute('aria-describedby', described ? `${described} ${id}` : id);
  }
  return error;
}

function showFieldError(input, message) {
  getErrorElement(input).textContent = message;
  input.setAttribute('aria-invalid', 'true');
  return false;
}

function clearFieldError(input) {
  getErrorElement(input).textContent = '';
  input.removeAttribute('aria-invalid');
  return true;
}

// type: "success" or "error"
function showStatus(element, type, message) {
  element.textContent = message;
  element.className = `form-status form-status--${type}`;
}

/* ---------- Field checks (each returns true / false) ---------- */

function checkUsernameFormat(input) {
  const value = input.value.trim();
  if (value === '') return showFieldError(input, 'Enter your username.');
  if (value.length < 3 || value.length > 20) {
    return showFieldError(input, `Username must be 3–20 characters long (now ${value.length}).`);
  }
  if (!USERNAME_RE.test(value)) {
    return showFieldError(input, 'Use only Latin letters, digits and underscores.');
  }
  return clearFieldError(input);
}

function checkRequired(input, message) {
  return input.value === '' ? showFieldError(input, message) : clearFieldError(input);
}

/* ---------- Log in ---------- */

function initLogin(form) {
  const username = form.elements.username;
  const password = form.elements.password;
  const status = document.getElementById('login-status');
  const headerButton = document.querySelector('.site-header__actions .button');
  let attempts = 0;

  form.noValidate = true; // our own messages replace the browser bubbles

  username.addEventListener('blur', () => checkUsernameFormat(username));
  username.addEventListener('input', () => clearFieldError(username));
  password.addEventListener('input', () => clearFieldError(password));

  form.addEventListener('submit', (event) => {
    event.preventDefault(); // stay on the page

    const formatOk = checkUsernameFormat(username);
    const passwordOk = checkRequired(password, 'Enter your password.');
    if (!formatOk || !passwordOk) {
      showStatus(status, 'error', 'Please fix the highlighted fields.');
      return;
    }

    const user = DEMO_USERS.find((u) =>
      u.username === username.value.trim().toLowerCase() && u.password === password.value);

    if (user === undefined) {
      attempts += 1;
      password.value = '';
      password.focus();
      showStatus(status, 'error', `Wrong username or password. Failed attempts: ${attempts}.`);
      return;
    }

    attempts = 0;
    showStatus(status, 'success', `Welcome back, ${user.displayName}! You are logged in (demo: nothing is saved yet).`);
    headerButton.textContent = user.displayName; // another part of the page changes too
    headerButton.removeAttribute('aria-current');
    form.reset();
  });
}

/* ---------- Sign up ---------- */

function initSignup(form) {
  const { username, email, password, password_repeat: repeat } = form.elements;
  const status = document.getElementById('signup-status');
  const match = document.getElementById('s-password-match');

  form.noValidate = true;

  const checkUsername = () => {
    if (!checkUsernameFormat(username)) return false;
    const taken = DEMO_USERS.some((u) => u.username === username.value.trim().toLowerCase());
    return taken ? showFieldError(username, 'This username is already taken.') : clearFieldError(username);
  };

  const checkEmail = () => (EMAIL_RE.test(email.value.trim())
    ? clearFieldError(email)
    : showFieldError(email, 'Enter an e-mail like name@example.com.'));

  const checkPassword = () => (password.value.length >= MIN_PASSWORD
    ? clearFieldError(password)
    : showFieldError(password, `At least ${MIN_PASSWORD} characters (now ${password.value.length}).`));

  // Live comparison of the two passwords: "✓ match" line or an error under the field
  const checkRepeat = (onSubmit) => {
    const same = repeat.value !== '' && repeat.value === password.value;
    match.textContent = same ? '✓ Passwords match' : '';
    if (same) return clearFieldError(repeat);
    if (repeat.value === '') {
      return onSubmit ? showFieldError(repeat, 'Repeat your password.') : clearFieldError(repeat);
    }
    return showFieldError(repeat, 'Passwords do not match.');
  };

  username.addEventListener('blur', checkUsername);
  email.addEventListener('blur', checkEmail);
  password.addEventListener('blur', checkPassword);
  username.addEventListener('input', () => clearFieldError(username));
  email.addEventListener('input', () => clearFieldError(email));
  password.addEventListener('input', () => checkRepeat(false));
  repeat.addEventListener('input', () => checkRepeat(false));

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const results = [checkUsername(), checkEmail(), checkPassword(), checkRepeat(true)];

    if (results.includes(false)) {
      showStatus(status, 'error', 'Please fix the highlighted fields.');
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    showStatus(status, 'success', `Welcome to the Codex, ${username.value.trim()}! Your account is ready (demo: nothing is saved yet).`);
    form.reset();
    match.textContent = '';
  });
}

/* ---------- Start ---------- */
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
if (loginForm) initLogin(loginForm);
if (signupForm) initSignup(signupForm);
