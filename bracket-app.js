import { affectedMatches, bracketRounds, bracketShareText, createBracket, parseBracket, serializeBracket, setBracketResult } from './bracket.js?v=3831ba4204a8';
import { bracketStorageKey, deleteBracket, readBrackets, saveBracket } from './bracket-storage.js?v=3831ba4204a8';
import { downloadBracket } from './bracket-export.js?v=3831ba4204a8';
import { renderBracket } from './bracket-render.js?v=3831ba4204a8';
import { escapeHtml } from './render.js?v=3831ba4204a8';
import { trackSchedule } from './analytics.js?v=3831ba4204a8';

const form = document.querySelector('#bracket-form');
const names = document.querySelector('#bracket-names');
const seeding = document.querySelector('#bracket-seeding');
const board = document.querySelector('#bracket-board');
const result = document.querySelector('#bracket-result');
const title = document.querySelector('#bracket-title');
const message = document.querySelector('#bracket-message');
const saveStatus = document.querySelector('#bracket-save-status');
const library = document.querySelector('#bracket-library');
const roundSelect = document.querySelector('#bracket-round-select');
const dialog = document.querySelector('#bracket-result-dialog');
const scoreForm = document.querySelector('#bracket-score-form');
const scoreError = document.querySelector('#bracket-score-error');
const manualCopy = document.querySelector('#bracket-manual-copy');
let tournament;
let editing;
const shared = new Set();

function notify(text) {
  message.textContent = text;
  message.hidden = !text;
}

function refreshLibrary() {
  try {
    const saved = readBrackets();
    library.innerHTML = saved.length ? saved.map(entry => `<li>
      <button class="example-button" type="button" data-open="${escapeHtml(entry.id)}">${escapeHtml(entry.participants.map(player => player.name).join(', '))}</button>
      <span class="step-hint">${entry.participants.length} entries · ${escapeHtml(new Date(entry.created).toLocaleDateString())}</span>
      <button class="example-button" type="button" data-delete="${escapeHtml(entry.id)}" aria-label="Delete saved tournament for ${escapeHtml(entry.participants[0].name)}">Delete</button>
    </li>`).join('') : '<li>No saved tournaments yet.</li>';
  } catch {
    library.textContent = 'Saved tournaments are unavailable. Download your saved data before clearing it.';
  }
}

function persist() {
  try {
    saveBracket(tournament);
    saveStatus.textContent = 'Saved on this browser.';
    refreshLibrary();
  } catch {
    saveStatus.textContent = 'Not saved on this browser. Export JSON to keep your tournament.';
  }
}

function selectRound() {
  for (const [index, section] of board.querySelectorAll('.bracket-round').entries()) {
    section.classList.toggle('bracket-round-selected', String(index) === roundSelect.value);
  }
}

function render() {
  const selected = roundSelect.value;
  board.innerHTML = renderBracket(tournament);
  roundSelect.replaceChildren(...bracketRounds(tournament).map((round, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = round[0].round;
    return option;
  }));
  roundSelect.value = selected || '0';
  if (!roundSelect.value) roundSelect.value = '0';
  selectRound();
  result.hidden = false;
  manualCopy.hidden = true;
}

function install(next) {
  tournament = next;
  names.value = next.seeds.map(id => next.participants.find(player => player.id === id).name).join('\n');
  seeding.value = 'manual';
  render();
  persist();
  title.focus();
}

function confirmReplacement() {
  return !tournament || confirm('Replace the bracket on screen? Export JSON first if it is not saved.');
}

form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const entries = names.value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
    const next = createBracket(entries, {
      id: crypto.randomUUID(),
      random: seeding.value === 'random' ? Math.random : undefined,
    });
    if (!confirmReplacement()) return;
    install(next);
    trackSchedule('schedule_generated', 'single-elimination', entries.length);
    notify('');
  } catch (error) {
    notify(error.message);
    message.focus();
  }
});

board.addEventListener('click', event => {
  const source = event.target.closest('a[href^="#bracket-"]');
  if (source) {
    const target = board.querySelector(source.getAttribute('href'));
    if (target) {
      event.preventDefault();
      const section = target.closest('.bracket-round');
      roundSelect.value = String([...board.querySelectorAll('.bracket-round')].indexOf(section));
      selectRound();
      target.focus();
      target.scrollIntoView({ block: 'nearest' });
    }
    return;
  }
  const button = event.target.closest('[data-match]');
  if (!button) return;
  editing = bracketRounds(tournament).flat().find(match => match.id === button.dataset.match);
  const playerName = id => tournament.participants.find(player => player.id === id).name;
  document.querySelector('#bracket-edit-title').textContent = 'Result · ' + editing.id;
  document.querySelector('#bracket-winner-options').innerHTML = '<legend>Winner</legend>' +
    editing.sides.map((side, index) => `<label class="bracket-winner-option">
      <input type="radio" name="winner" value="${side.participant}" required${editing.winner === side.participant ? ' checked' : ''}>
      <span>${escapeHtml(playerName(side.participant))}</span>
    </label>`).join('');
  document.querySelector('#bracket-scores').innerHTML = editing.sides.map((side, index) => `
    <label class="field" for="bracket-score-${index}"><span>${escapeHtml(playerName(side.participant))} score</span>
      <input type="number" id="bracket-score-${index}" name="score${index}" min="0" max="9999" step="1" inputmode="numeric" value="${editing.result?.scores?.[index] ?? ''}">
    </label>`).join('');
  scoreError.hidden = true;
  document.querySelector('#bracket-remove-result').hidden = !editing.result;
  dialog.showModal();
});

function commitResult(nextResult) {
  const changedWinner = (nextResult?.winner ?? null) !== (editing.winner ?? null);
  const affected = changedWinner ? affectedMatches(tournament, editing.id).length : 0;
  if (affected && !confirm('This change clears ' + affected + ' later result(s). Continue?')) return;
  try {
    tournament = setBracketResult(tournament, editing.id, nextResult);
    dialog.close();
    render();
    persist();
    board.querySelector('[data-match="' + editing.id + '"]')?.focus();
    notify(nextResult ? 'Result updated.' : 'Result cleared.');
  } catch (error) {
    scoreError.textContent = error.message;
    scoreError.hidden = false;
  }
}

scoreForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(scoreForm);
  const first = data.get('score0');
  const second = data.get('score1');
  const scores = first === '' && second === '' ? null : [first === '' ? NaN : Number(first), second === '' ? NaN : Number(second)];
  commitResult({ winner: data.get('winner'), scores });
});
document.querySelector('#bracket-remove-result').addEventListener('click', () => commitResult(null));
document.querySelector('#bracket-cancel-result').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => board.querySelector('[data-match="' + editing.id + '"]')?.focus());
roundSelect.addEventListener('change', selectRound);
document.querySelector('#bracket-save').addEventListener('click', persist);
document.querySelector('#bracket-json').addEventListener('click', () => {
  downloadBracket(serializeBracket(tournament), 'matchrounds-' + tournament.id + '.json', 'application/json');
});
document.querySelector('#bracket-share').addEventListener('click', async () => {
  const text = bracketShareText(tournament);
  const id = tournament.id;
  const participantCount = tournament.participants.length;
  try {
    if (navigator.share) await navigator.share({ text });
    else await navigator.clipboard.writeText(text);
    if (!shared.has(id)) {
      shared.add(id);
      trackSchedule('schedule_share_used', 'single-elimination', participantCount);
    }
    notify(navigator.share ? 'Bracket shared.' : 'Bracket copied.');
  } catch (error) {
    if (error.name === 'AbortError') return;
    manualCopy.value = text;
    manualCopy.hidden = false;
    manualCopy.focus();
    manualCopy.select();
    notify('Copy the bracket text below, or export JSON.');
  }
});
document.querySelector('#bracket-reset').addEventListener('click', () => {
  if (!confirm('Clear all results? The players and seed order will stay in place.')) return;
  tournament = { ...tournament, results: {} };
  render();
  persist();
  title.focus();
  notify('Results reset.');
});
library.addEventListener('click', event => {
  const button = event.target.closest('[data-open], [data-delete]');
  if (!button) return;
  try {
    if (button.dataset.open) {
      const next = readBrackets().find(entry => entry.id === button.dataset.open);
      if (!next) throw new Error('This saved tournament is no longer available.');
      if (confirmReplacement()) install(next);
    } else if (confirm('Delete this saved tournament?')) {
      deleteBracket(button.dataset.delete);
      if (tournament?.id === button.dataset.delete) saveStatus.textContent = 'Removed from saved tournaments. Export JSON to keep a copy.';
      refreshLibrary();
    }
  } catch (error) { notify(error.message); }
});
document.querySelector('#bracket-import').addEventListener('change', async event => {
  const file = event.target.files[0];
  try {
    if (!file) return;
    if (file.size > 100000) throw new Error('Choose a tournament JSON file smaller than 100 KB.');
    const next = parseBracket(await file.text());
    if (confirmReplacement()) install(next);
  } catch (error) { notify(error.message); }
  finally { event.target.value = ''; }
});
document.querySelector('#bracket-backup').addEventListener('click', () => {
  try {
    downloadBracket(localStorage.getItem(bracketStorageKey) ?? '[]', 'matchrounds-saved-data.json', 'application/json');
  } catch { notify('The browser cannot access saved data. Export the bracket on screen if available.'); }
});
document.querySelector('#bracket-clear-storage').addEventListener('click', () => {
  if (!confirm('Delete all tournaments saved on this browser? Download your saved data first.')) return;
  try {
    localStorage.removeItem(bracketStorageKey);
    if (tournament) saveStatus.textContent = 'Not saved. Export JSON or save this tournament again.';
    refreshLibrary();
  } catch { notify('The browser could not clear saved tournaments.'); }
});
refreshLibrary();
