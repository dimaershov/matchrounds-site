import { bracketRounds, champion } from './bracket.js?v=3831ba4204a8';
import { escapeHtml } from './render.js?v=3831ba4204a8';

export function renderBracket(tournament) {
  const name = id => tournament.participants.find(player => player.id === id)?.name ?? 'To be decided';
  const winner = champion(tournament);
  return `${winner ? `<p class="bracket-champion" role="status">Champion · <strong>${escapeHtml(name(winner))}</strong></p>` : ''}
  <div class="bracket-columns">${bracketRounds(tournament).map((round, roundIndex) => `
    <section class="bracket-round" id="bracket-round-${roundIndex + 1}" aria-labelledby="bracket-round-title-${roundIndex + 1}">
      <h3 id="bracket-round-title-${roundIndex + 1}">${round[0].round}</h3>
      <ol class="bracket-matches">${round.map(match => `
        <li class="bracket-match" id="bracket-${match.id}" tabindex="-1">
          <span class="bracket-match-id">Match ${match.id}</span>
          ${match.sides.map((side, index) => `<div class="bracket-side${side.participant && side.participant === match.winner ? ' bracket-winner' : ''}">
            <span>${side.participant ? escapeHtml(name(side.participant)) : side.ready ? 'BYE' : `<a href="#bracket-${side.source}">Winner of ${side.source}</a>`}</span>
            ${match.result?.scores ? `<span class="bracket-score">${match.result.scores[index]}</span>` : ''}
          </div>`).join('')}
          ${match.bye ? '<p class="bracket-note">Advances automatically</p>' : match.ready
            ? `<button class="example-button" type="button" data-match="${match.id}" aria-label="${match.result ? 'Edit' : 'Enter'} result for match ${match.id}">${match.result ? 'Edit result' : 'Enter result'}</button>`
            : '<p class="bracket-note">Waiting for earlier results</p>'}
        </li>`).join('')}
      </ol>
    </section>`).join('')}</div>`;
}
