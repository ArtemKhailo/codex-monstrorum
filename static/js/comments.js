'use strict';
/* =====================================================================
   Codex Monstrorum — Lab 6: comments on the monster page through our REST API.
   The page itself comes from the server (Lab 5) and works without JavaScript.
   With JavaScript this script:
   - replaces the page links with a "Load more comments" button:
       GET /api/monsters/{index}/comments.html?page=N → ready <li> items (HTML);
   - sends a new comment without reloading the page:
       POST /api/monsters/{index}/comments (JSON) → the new <li> + the new rating;
   - deletes your own comment:
       DELETE /api/comments/{id} (two clicks: "Delete" → "Sure?").
   ===================================================================== */

const section = document.getElementById('comments');

if (section) {
  const index = section.dataset.index;
  let page = Number(section.dataset.page);
  let totalPages = Number(section.dataset.totalPages);

  const list = document.getElementById('comments-list');
  const pagination = section.querySelector('.pagination');
  const loadMoreBox = section.querySelector('.load-more');
  const loadMoreButton = document.getElementById('load-more');
  const loadMoreStatus = document.getElementById('load-more-status');
  const position = document.getElementById('comments-position');
  const summary = document.getElementById('rating-summary');
  const form = document.getElementById('comment-form');

  const setStatus = (element, type, message) => {
    element.textContent = message;
    element.className = type ? `form-status form-status--${type}` : 'form-status';
  };

  // fetch() with a time limit; turns any failure into a message for the user
  async function callApi(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
      });
      if (!response.ok) {
        const answer = await response.json().catch(() => null);
        throw new Error(answer?.error?.message ?? `The server answered ${response.status}.`);
      }
      return response;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The server did not answer in time.');
      if (error instanceof TypeError) throw new Error('No connection to the server.');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  function showSummary(total, average) {
    summary.textContent = total > 0
      ? `${'★'.repeat(Math.round(average))}${'☆'.repeat(5 - Math.round(average))} ${average} out of 5 · ${total} ${total === 1 ? 'rating' : 'ratings'}`
      : 'No comments yet — be the first to share how this monster played at your table.';
  }

  function showDeleteButtons(root) {
    root.querySelectorAll('[data-delete-comment]').forEach((button) => { button.hidden = false; });
  }

  function updateLoadMore() {
    loadMoreBox.hidden = page >= totalPages;
    if (position) position.textContent = list.children.length ? `Showing ${list.children.length} · newest first` : '';
  }

  /* ---------- Load more ---------- */

  // Script is here → page links are not needed any more
  if (pagination) pagination.hidden = true;
  showDeleteButtons(list);
  updateLoadMore();

  loadMoreButton.addEventListener('click', async () => {
    loadMoreButton.disabled = true; // one request at a time
    loadMoreButton.textContent = 'Loading…';
    setStatus(loadMoreStatus, '', '');
    try {
      const response = await callApi(`/api/monsters/${encodeURIComponent(index)}/comments.html?page=${page + 1}`);
      // A comment added or deleted meanwhile shifts the pages by one: skip items that are already shown
      const template = document.createElement('template');
      template.innerHTML = await response.text();
      template.content.querySelectorAll('li[data-comment-id]').forEach((item) => {
        if (!list.querySelector(`li[data-comment-id="${item.dataset.commentId}"]`)) list.append(item);
      });
      showDeleteButtons(list);
      page = Number(response.headers.get('X-Page'));
      totalPages = Number(response.headers.get('X-Total-Pages'));
    } catch (error) {
      setStatus(loadMoreStatus, 'error', `${error.message} Try again.`);
    } finally {
      loadMoreButton.disabled = false;
      loadMoreButton.textContent = 'Load more comments';
      updateLoadMore();
    }
  });

  /* ---------- New comment ---------- */

  if (form) {
    const status = document.getElementById('comment-status');
    const submit = form.querySelector('button[type="submit"]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      submit.disabled = true;
      setStatus(status, '', 'Saving…');
      try {
        const response = await callApi(`/api/monsters/${encodeURIComponent(index)}/comments`, {
          method: 'POST',
          body: JSON.stringify({ rating: Number(form.elements.rating.value), body: form.elements.body.value }),
        });
        const answer = await response.json();
        list.insertAdjacentHTML('afterbegin', answer.html);
        showDeleteButtons(list);
        showSummary(answer.total, answer.average);
        updateLoadMore();
        form.elements.body.value = '';
        setStatus(status, 'success', 'Thank you! Your comment is saved.');
      } catch (error) {
        setStatus(status, 'error', error.message);
      } finally {
        submit.disabled = false;
      }
    });
  }

  /* ---------- Delete (event delegation: works for comments added later too) ---------- */

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-delete-comment]');
    if (!button) return;
    if (button.dataset.confirming !== 'yes') {
      button.dataset.confirming = 'yes';
      button.textContent = 'Sure? Click again';
      return;
    }
    button.disabled = true;
    try {
      const response = await callApi(`/api/comments/${button.dataset.deleteComment}`, { method: 'DELETE' });
      const answer = await response.json();
      button.closest('li').remove();
      showSummary(answer.total, answer.average);
      updateLoadMore();
    } catch (error) {
      button.disabled = false;
      button.textContent = `${error.message} Retry?`;
    }
  });
}
