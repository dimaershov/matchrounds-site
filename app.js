import { createSchedule, formatTime, seededRandom, slotsInBooking } from './schedule.js?v=3831ba4204a8';
import { renderRotationCheck, renderRounds, scheduleShareText } from './render.js?v=3831ba4204a8';
import { copy } from './copy.js?v=3831ba4204a8';
import { trackSchedule } from './analytics.js?v=3831ba4204a8';

const language = document.documentElement.lang;
const text = copy[language];
const steps = text.steps;
const form = document.querySelector('#setup-form');
const scheduleText = { ...text, ...text.venues?.[form.dataset.venue] };
const exampleNames = JSON.parse(form.dataset.example).join('\n');
const namesInput = form.elements.namedItem('names');
const namesLabel = document.querySelector('#names-label');
const error = document.querySelector('#form-error');
const timing = document.querySelector('#timing');
const timingSummary = document.querySelector('#timing-summary');
const startInput = form.elements.namedItem('start');
const matchInput = form.elements.namedItem('match');
const results = document.querySelector('#results');
const resultTitle = document.querySelector('#results-title');
const resultSummary = document.querySelector('#results-summary') ?? resultTitle;
const bookingNote = document.querySelector('#booking-note');
const copyNote = document.querySelector('#copy-note');
const copyButton = document.querySelector('#copy');
const telegramButton = document.querySelector('#share-telegram');
const botButton = document.querySelector('#send-telegram-bot');
const botExport = document.querySelector('#telegram-bot-export');
const botNote = document.querySelector('#telegram-bot-note');
const botLink = document.querySelector('#telegram-bot-link');
const copyText = document.querySelector('#copy-text');
const counts = document.querySelector('#counts');
const playCounts = document.querySelector('#play-counts');
const rotationCheck = document.querySelector('#rotation-check');
const rounds = document.querySelector('#rounds');
const setup = document.querySelector('#setup');
const participantsStep = document.querySelector('#participants-step');
const settingsStep = document.querySelector('#settings-step');
const stepSubmit = document.querySelector('#step-submit');
const exampleButton = document.querySelector('#example');
const backButton = document.querySelector('#back');
const progress = document.querySelectorAll('.step-progress li');
const formatHint = document.querySelector('#format-hint');
const formatChoices = document.querySelectorAll('[data-select-format]');
let step = 0;
let current;
let botRequest;
let botExpiry;

function resetBotExport(enabled) {
  if (!botButton) return;
  botRequest?.abort();
  clearTimeout(botExpiry);
  botButton.disabled = !enabled;
  botExport.hidden = true;
  botLink.hidden = true;
  botLink.removeAttribute('href');
}

function readNames() {
  return namesInput.value.split(/\r?\n/).map(name => name.trim()).filter(Boolean);
}

function showMessage(element, message = '') {
  element.textContent = message;
  element.hidden = !message;
}

function showError(field, message) {
  if (timing.contains(field)) timing.open = true;
  showMessage(error, message);
  field.focus();
}

function validateNames(names, minimum) {
  if (!names.length) {
    showError(namesInput, text.empty);
    return false;
  }
  if (names.length < minimum || names.length > 32) {
    showError(namesInput, text.nameLimit(minimum));
    return false;
  }

  const distinct = new Set(names.map(name => name.normalize().replace(/\s+/g, ' ').toLocaleLowerCase(language)));
  if (distinct.size !== names.length) {
    showError(namesInput, text.duplicateNames);
    return false;
  }
  if (names.some(name => name.length > 45)) {
    showError(namesInput, text.longName);
    return false;
  }
  return true;
}

function getSettings() {
  const fields = new FormData(form);
  const names = readNames();
  const mode = fields.get('mode');
  if (!validateNames(names, !steps && mode === 'rotation' ? 4 : 2)) return null;

  if (steps && mode === 'rotation' && names.length < 4) {
    showError(form.querySelector('[value="rotation"]'), steps.rotationMinimum);
    return null;
  }

  const invalid = [...form.elements].find(field => !field.validity?.valid && field.willValidate);
  if (invalid) {
    showError(invalid, text.invalid(invalid.labels[0].textContent.trim()));
    return null;
  }

  const total = Number(fields.get('total'));
  const match = Number(fields.get('match'));
  const pause = Number(fields.get('pause'));
  if (mode === 'rotation' && slotsInBooking(total, match, pause) < 1) {
    showError(form.elements.namedItem('total'), text.tooShort);
    return null;
  }

  const [hours, minutes] = fields.get('start').split(':').map(Number);
  return { names, mode, courts: Number(fields.get('courts')), total, match, pause, start: hours * 60 + minutes };
}

function showStep(next) {
  step = next;
  setup.hidden = next === 2;
  participantsStep.hidden = exampleButton.hidden = next !== 0;
  settingsStep.hidden = backButton.hidden = next !== 1;
  stepSubmit.textContent = next === 0 ? steps.next : steps.generate;
  results.hidden = next !== 2;
  progress.forEach((item, index) => {
    if (index === next) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  showMessage(error);
  const heading = document.querySelector(['#participants-title', '#settings-title', '#results-title'][next]);
  heading.focus();
}

function generate({ random, demo = false } = {}) {
  showMessage(error);
  const settings = getSettings();
  if (!settings) return;
  const { names, mode, total } = settings;
  const schedule = createSchedule(settings, random);
  const isExample = demo || names.join('\n') === exampleNames;
  current = { schedule, names, mode, isExample };
  if (!isExample) trackSchedule('schedule_generated', mode, names.length);

  resultSummary.textContent = text.resultSummary(schedule.rounds.length, schedule.duration)
    + ' · ' + text.finish(formatTime(schedule.rounds.at(-1).end));
  rounds.innerHTML = renderRounds(schedule, names, scheduleText);
  rotationCheck.hidden = !schedule.rotationCheck;
  rotationCheck.innerHTML = schedule.rotationCheck
    ? renderRotationCheck(schedule.rotationCheck, names, text.rotationCheck) : '';
  playCounts.hidden = !!schedule.rotationCheck;
  counts.replaceChildren(...(schedule.rotationCheck ? [] : names).map((name, index) => {
    const item = document.createElement('li');
    item.textContent = `${name} · ${schedule.counts[index]}`;
    return item;
  }));

  const extra = schedule.duration - total;
  showMessage(bookingNote, extra > 0 ? text.extraTime(extra) : '');
  copyButton.disabled = false;
  telegramButton.disabled = false;
  resetBotExport(true);
  showMessage(copyNote);
  copyText.hidden = true;
  if (steps) {
    showStep(2);
    return;
  }
  results.hidden = false;
  resultTitle.focus({ preventScroll: true });
  if (matchMedia('(max-width: 760px)').matches) {
    results.scrollIntoView({ block: 'start' });
  }
}

function onFormEdit() {
  const mode = form.elements.namedItem('mode').value;
  for (const choice of formatChoices) {
    if (choice.dataset.selectFormat === mode) choice.setAttribute('aria-current', 'true');
    else choice.removeAttribute('aria-current');
  }
  if (steps) formatHint.textContent = steps.formatHint[mode];
  else namesLabel.textContent = mode === 'rotation' ? text.players : text.participants;
  timingSummary.textContent = startInput.validity.valid && matchInput.validity.valid
    ? text.timingSummary(startInput.value, matchInput.value)
    : '';
  copyButton.disabled = true;
  telegramButton.disabled = true;
  resetBotExport(false);
  copyText.hidden = true;
  showMessage(copyNote);
  showMessage(error);
  if (!results.hidden) showMessage(bookingNote, text.changed);
  current = undefined;
}

form.addEventListener('input', onFormEdit);

function selectFormat(mode) {
  if (mode !== 'rotation' && mode !== 'round-robin') return;
  form.elements.namedItem('mode').value = mode;
  onFormEdit();
  showStep(0);
}

for (const choice of formatChoices) {
  choice.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    selectFormat(choice.dataset.selectFormat);
  });
}

if (formatChoices.length) {
  const requested = new URLSearchParams(location.search).get('format');
  if (requested === 'rotation' || requested === 'round-robin') {
    selectFormat(requested);
  } else {
    for (const choice of formatChoices) {
      if (choice.dataset.selectFormat === form.elements.namedItem('mode').value) {
        choice.setAttribute('aria-current', 'true');
      }
    }
  }
}

function fillExample() {
  form.reset();
  namesInput.value = exampleNames;
  onFormEdit();
}

exampleButton.addEventListener('click', () => {
  fillExample();
  namesInput.focus();
});

const useScheduleExample = document.querySelector('#use-schedule-example');
if (useScheduleExample) {
  useScheduleExample.hidden = false;
  useScheduleExample.addEventListener('click', () => {
    fillExample();
    generate({ random: seededRandom(42) });
  });
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (steps && step === 0) {
    const names = readNames();
    if (!validateNames(names, 2)) return;
    if (names.length < 4 && form.elements.namedItem('mode').value === 'rotation') {
      form.querySelector('[value="round-robin"]').checked = true;
      onFormEdit();
    }
    showStep(1);
    return;
  }
  generate();
});

if (steps) {
  backButton.addEventListener('click', () => showStep(0));
  document.querySelector('#edit-setup').addEventListener('click', () => {
    current = undefined;
    resetBotExport(false);
    showStep(1);
  });
}

function recordShare(result) {
  if (result.isExample || result.shareRecorded) return;
  result.shareRecorded = true;
  trackSchedule('schedule_share_used', result.mode, result.names.length);
}

async function copySchedule(result, value, { success, fallback }) {
  try {
    await navigator.clipboard.writeText(value);
    if (current !== result) return;
    copyText.hidden = true;
    showMessage(copyNote, success);
    if (!result.isExample) trackSchedule('schedule_copied', result.mode, result.names.length);
    recordShare(result);
  } catch {
    if (current !== result) return;
    copyText.value = value;
    copyText.hidden = false;
    copyText.focus();
    copyText.select();
    showMessage(copyNote, fallback);
  }
}

const canonicalUrl = document.querySelector('link[rel="canonical"]').href;
copyButton.addEventListener('click', () => {
  const result = current;
  if (!result) return;
  const value = scheduleShareText(result.schedule, result.names, result.mode, canonicalUrl, scheduleText);
  void copySchedule(result, value, { success: text.copied, fallback: text.clipboardBlocked });
});

telegramButton.addEventListener('click', () => {
  const result = current;
  if (!result) return;
  const { schedule, names, mode, isExample } = result;
  if (!isExample) trackSchedule('telegram_share_clicked', mode, names.length);

  const shareUrl = new URL('https://t.me/share/url');
  shareUrl.searchParams.set('url', canonicalUrl);
  const message = scheduleShareText(schedule, names, mode, '', scheduleText, { bold: false });
  shareUrl.searchParams.set('text', message);
  // Leave room for the browser-to-app handoff with long or non-ASCII names.
  if (shareUrl.href.length > 1800) {
    const value = message + '\n\n' + scheduleText.link + ': ' + canonicalUrl;
    void copySchedule(result, value, { success: text.telegramCopied, fallback: text.telegramManual });
    return;
  }

  copyText.hidden = true;
  showMessage(copyNote);
  window.open(shareUrl.href, '_blank', 'noopener,noreferrer');
  recordShare(result);
});

botLink?.addEventListener('click', () => {
  if (current && !botLink.hidden) recordShare(current);
});

botButton?.addEventListener('click', async () => {
  const result = current;
  if (!result) return;
  resetBotExport(false);
  const request = new AbortController();
  botRequest = request;
  botExport.hidden = false;
  botNote.textContent = text.telegramBotPreparing;
  const value = scheduleShareText(result.schedule, result.names, result.mode, canonicalUrl, scheduleText, { bold: false });
  const sentAt = Date.now();
  try {
    const response = await fetch(botButton.dataset.endpoint, {
      method: 'POST',
      body: value,
      credentials: 'omit',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) throw new Error('Export failed');
    const { id, username } = await response.json();
    if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) ||
      typeof username !== 'string' || !/^[a-z0-9_]{2,29}bot$/i.test(username)) throw new Error('Invalid export link');
    if (request.signal.aborted) return;
    botLink.href = `https://t.me/${username}?start=${id}`;
    botLink.hidden = false;
    botNote.textContent = text.telegramBotReady;
    botLink.focus();
    botExpiry = setTimeout(() => {
      botLink.hidden = true;
      botLink.removeAttribute('href');
      botNote.textContent = text.telegramBotExpired;
    }, 15 * 60 * 1000 - (Date.now() - sentAt));
  } catch {
    if (!request.signal.aborted) botNote.textContent = text.telegramBotFailed;
  } finally {
    if (!request.signal.aborted) botButton.disabled = false;
  }
});
