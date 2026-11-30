// Pure JSON data and operations, shared with JavaScriptCore on iOS.
export const bracketVersion = 1;

export function createBracket(names, { random, id = 'tournament', created = new Date().toISOString() } = {}) {
  if (!Array.isArray(names) || names.length < 2 || names.length > 32) {
    throw new Error('Enter 2–32 players or teams.');
  }
  if (!names.every(name => typeof name === 'string' && name.trim() && name.trim().length <= 45)) {
    throw new Error('Use a name of 1–45 characters for every entry.');
  }
  const participants = names.map((name, index) => ({ id: 'p' + (index + 1), name: name.trim() }));
  const seeds = participants.map(player => player.id);
  if (random) {
    for (let index = seeds.length - 1; index > 0; index--) {
      const value = random();
      if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('Invalid random draw.');
      const other = Math.floor(value * (index + 1));
      [seeds[index], seeds[other]] = [seeds[other], seeds[index]];
    }
  }
  return { version: bracketVersion, format: 'single-elimination', id, created, participants, seeds, results: {} };
}

export function bracketRounds(tournament) {
  let size = 2;
  while (size < tournament.participants.length) size *= 2;
  let positions = [1, 2];
  while (positions.length < size) {
    const sum = positions.length * 2 + 1;
    positions = positions.flatMap(seed => [seed, sum - seed]);
  }
  const rounds = [];
  let slots = positions.map(seed => ({
    participant: tournament.seeds[seed - 1] ?? null,
    ready: true,
    source: null,
  }));
  while (slots.length > 1) {
    const round = slots.length === 2 ? 'Final' : slots.length === 4 ? 'Semifinals' : slots.length === 8 ? 'Quarterfinals' : 'Round of ' + slots.length;
    const matches = [];
    for (let index = 0; index < slots.length; index += 2) {
      const id = 'r' + (rounds.length + 1) + 'm' + (index / 2 + 1);
      const sides = [slots[index], slots[index + 1]];
      const known = sides.every(side => side.ready);
      const players = sides.map(side => side.participant).filter(Boolean);
      const bye = known && players.length < 2;
      const result = tournament.results[id] ?? null;
      const winner = bye ? players[0] ?? null : result?.winner ?? null;
      matches.push({ id, round, sides, bye, result, winner, ready: known && players.length === 2 });
    }
    rounds.push(matches);
    slots = matches.map(match => ({
      participant: match.winner,
      ready: match.bye || !!match.winner,
      source: match.id,
    }));
  }
  return rounds;
}

export function champion(tournament) {
  return bracketRounds(tournament).at(-1)[0].winner;
}

export function affectedMatches(tournament, matchID) {
  const affected = new Set([matchID]);
  const descendants = [];
  for (const round of bracketRounds(tournament)) {
    for (const match of round) {
      if (match.sides.some(side => affected.has(side.source))) {
        affected.add(match.id);
        if (tournament.results[match.id]) descendants.push(match.id);
      }
    }
  }
  return descendants;
}

export function setBracketResult(tournament, matchID, result) {
  const match = bracketRounds(tournament).flat().find(item => item.id === matchID);
  if (!match || !match.ready || match.bye) throw new Error('Both players must be known before entering a result.');
  if (result !== null) {
    if (!result || !match.sides.some(side => side.participant === result.winner)) {
      throw new Error('Choose one of the two players as the winner.');
    }
    if (result.scores !== null && (
      !Array.isArray(result.scores) || result.scores.length !== 2 ||
      !result.scores.every(score => Number.isSafeInteger(score) && score >= 0 && score <= 9999)
    )) throw new Error('Enter two whole scores from 0 to 9999, or leave both blank.');
  }
  const results = { ...tournament.results };
  if ((result?.winner ?? null) !== (match.result?.winner ?? null)) {
    for (const id of affectedMatches(tournament, matchID)) delete results[id];
  }
  if (result) results[matchID] = { winner: result.winner, scores: result.scores === null ? null : [...result.scores] };
  else delete results[matchID];
  return { ...tournament, results };
}

export function serializeBracket(tournament) {
  const orderedResults = {};
  for (const match of bracketRounds(tournament).flat()) {
    if (tournament.results[match.id]) orderedResults[match.id] = tournament.results[match.id];
  }
  return JSON.stringify({
    version: bracketVersion, format: 'single-elimination',
    id: tournament.id, created: tournament.created,
    participants: tournament.participants.map(player => ({ id: player.id, name: player.name })),
    seeds: [...tournament.seeds], results: orderedResults,
  });
}

export function parseBracket(json) {
  if (typeof json !== 'string' || json.length > 100000) throw new Error('This tournament file is too large.');
  let data;
  try { data = JSON.parse(json); } catch { throw new Error('This tournament file is not valid JSON.'); }
  if (!data || data.version !== bracketVersion || data.format !== 'single-elimination') {
    throw new Error('This tournament version is not supported.');
  }
  if (typeof data.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(data.id) ||
      typeof data.created !== 'string' || !Number.isFinite(Date.parse(data.created))) {
    throw new Error('Invalid tournament identity.');
  }
  if (!Array.isArray(data.participants) || data.participants.length < 2 || data.participants.length > 32 ||
      !data.participants.every(player => player && typeof player.id === 'string' &&
        /^[a-zA-Z0-9-]{1,80}$/.test(player.id) && typeof player.name === 'string' &&
        player.name.trim().length > 0 && player.name.length <= 45)) {
    throw new Error('Invalid tournament entries.');
  }
  const ids = data.participants.map(player => player.id);
  if (new Set(ids).size !== ids.length || !Array.isArray(data.seeds) ||
      data.seeds.length !== ids.length || new Set(data.seeds).size !== ids.length ||
      !data.seeds.every(id => ids.includes(id))) throw new Error('Invalid seed order.');
  if (!data.results || typeof data.results !== 'object' || Array.isArray(data.results)) {
    throw new Error('Invalid tournament results.');
  }
  let checked = {
    version: bracketVersion, format: data.format, id: data.id, created: data.created,
    participants: data.participants.map(player => ({ id: player.id, name: player.name })),
    seeds: [...data.seeds], results: {},
  };
  const matches = bracketRounds(checked).flat();
  if (Object.keys(data.results).some(id => !matches.some(match => match.id === id))) {
    throw new Error('Unknown match in tournament file.');
  }
  for (const match of matches) {
    if (Object.hasOwn(data.results, match.id)) checked = setBracketResult(checked, match.id, data.results[match.id]);
  }
  return checked;
}

export function bracketShareText(tournament) {
  const name = id => tournament.participants.find(player => player.id === id)?.name ?? 'To be decided';
  const lines = ['MatchRounds · Playoff bracket', tournament.participants.length + ' players or teams', ''];
  for (const round of bracketRounds(tournament)) {
    lines.push(round[0].round);
    for (const match of round) {
      const sides = match.sides.map(side => side.participant ? name(side.participant) : side.ready ? 'BYE' : 'Winner of ' + side.source);
      const score = match.result?.scores ? ' (' + match.result.scores.join('–') + ')' : '';
      const outcome = match.winner ? ' → ' + name(match.winner) + (match.bye ? ' advances automatically' : ' wins') : '';
      lines.push(match.id + ': ' + sides.join(' vs ') + score + outcome);
    }
    lines.push('');
  }
  const winner = champion(tournament);
  if (winner) lines.push('Champion: ' + name(winner), '');
  lines.push('https://dimaershov.github.io/matchrounds-site/tournament-bracket-generator/');
  return lines.join('\n');
}
