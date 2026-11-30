import { formatTime } from './schedule.js?v=3831ba4204a8';

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

export function renderRounds(schedule, names, text) {
  return schedule.rounds.map((round, index) => `
    <article class="round">
      <div class="round-head">
        <h3>${text.round} ${index + 1}</h3>
        <span>${formatTime(round.start)}–${formatTime(round.end)}</span>
      </div>
      <ul class="matches">
        ${round.matches.map(([left, right], court) => `
          <li class="match">
            <span class="court">${text.court} ${court + 1}</span>
            <span class="side">${left.map(player => escapeHtml(names[player])).join(' + ')}</span>
            <span class="versus">vs</span>
            <span class="side">${right.map(player => escapeHtml(names[player])).join(' + ')}</span>
          </li>`).join('')}
      </ul>
      ${round.resting.length ? `<p class="rest"><span>${text.rest}</span> ${round.resting.map(player => escapeHtml(names[player])).join(', ')}</p>` : ''}
    </article>`).join('');
}

export function scheduleShareText(schedule, names, mode, url, text, { bold = true } = {}) {
  const heading = value => bold ? `*${value}*` : value;
  const lines = [
    heading(`${text.schedule} · ${text[mode]}`),
    '',
  ];
  for (const [index, round] of schedule.rounds.entries()) {
    lines.push(`${heading(`${text.round} ${index + 1}`)} · ${formatTime(round.start)}–${formatTime(round.end)}`);
    for (const [court, [left, right]] of round.matches.entries()) {
      lines.push(`${text.court} ${court + 1}: ${left.map(player => names[player]).join(' + ')} vs ${right.map(player => names[player]).join(' + ')}`);
    }
    if (round.resting.length) {
      lines.push(text.rest + ': ' + round.resting.map(player => names[player]).join(', '));
    }
    lines.push('');
  }
  const check = schedule.rotationCheck;
  if (check) lines.push(text.rotationCheck.summary(check.repeatCount), '');
  if (url) lines.push(text.link + ': ' + url);
  return lines.join('\n').trim();
}

export function renderRotationCheck(check, names, labels) {
  return `<h3>${labels.title}</h3>
    <p class="rotation-summary">${labels.summary(check.repeatCount)}</p>
    ${check.minimumRepeats
      ? `<p class="step-hint">${labels.unavoidable(check.partnerSlots, check.possiblePairs, check.minimumRepeats)}</p>`
      : ''}
    <details>
      <summary>${labels.details}</summary>
      <table class="rotation-table" aria-label="${labels.title}">
        <thead><tr>
          <th scope="col">${labels.player}</th><th scope="col">${labels.played}</th>
          <th scope="col">${labels.sitOuts}</th><th scope="col">${labels.longestRest}</th>
        </tr></thead>
        <tbody>${check.players.map((player, index) => `
          <tr><th scope="row">${escapeHtml(names[index])}</th><td>${player.played}</td>
          <td>${player.sitOuts}</td><td>${player.longestRest}</td></tr>`).join('')}</tbody>
      </table>
      ${check.repeatedPartners.length ? `<p class="repeated-heading">${labels.partnerships}</p>
        <ul class="repeated-partners">${check.repeatedPartners.map(({ players, times }) =>
          `<li>${players.map(index => escapeHtml(names[index])).join(' + ')} · ${labels.uses(times)}</li>`).join('')}</ul>` : ''}
    </details>`;
}
