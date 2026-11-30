export function slotsInBooking(totalMinutes, matchMinutes, breakMinutes) {
  return Math.floor((totalMinutes + breakMinutes) / (matchMinutes + breakMinutes));
}

export function makeRoundRobin(count, courts) {
  const order = Array.from({ length: count }, (_, index) => index);
  if (count % 2) order.push(null);

  const rounds = [];
  for (let round = 0; round < order.length - 1; round++) {
    const pairs = [];
    for (let index = 0; index < order.length / 2; index++) {
      const left = order[index];
      const right = order[order.length - 1 - index];
      if (left === null || right === null) continue;
      pairs.push(round % 2 ? [[right], [left]] : [[left], [right]]);
    }
    for (let index = 0; index < pairs.length; index += courts) {
      rounds.push(pairs.slice(index, index + courts));
    }
    order.splice(1, 0, order.pop());
  }
  const fixtures = rounds.flat();
  const minimumRounds = Math.max(count - 1, Math.ceil(fixtures.length / courts));
  if (rounds.length === minimumRounds) return rounds;

  let best = rounds;
  let seed = count * 31 + courts;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let attempt = 0; attempt < 64; attempt++) {
    const slots = [];
    const occupied = [];
    for (const fixture of shuffled(fixtures, random)) {
      const [[left], [right]] = fixture;
      let slot = slots.findIndex((matches, index) =>
        matches.length < courts && !occupied[index].has(left) && !occupied[index].has(right)
      );
      if (slot === -1) {
        slot = slots.length;
        slots.push([]);
        occupied.push(new Set());
      }
      slots[slot].push(fixture);
      occupied[slot].add(left);
      occupied[slot].add(right);
    }
    if (slots.length < best.length) best = slots;
    if (best.length === minimumRounds) break;
  }
  return best;
}

function shuffled(items, random) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function pairKey(left, right, count) {
  return Math.min(left, right) * count + Math.max(left, right);
}

function evaluateLineup(lineup, count, partners, opponents, record = false) {
  let partnerRepeats = 0;
  let opponentCost = 0;
  for (let index = 0; index < lineup.length; index += 4) {
    const [a, b, c, d] = lineup.slice(index, index + 4);
    for (const [left, right] of [[a, b], [c, d]]) {
      const key = pairKey(left, right, count);
      if (partners[key]) partnerRepeats++;
      if (record) partners[key]++;
    }
    for (const [left, right] of [[a, c], [a, d], [b, c], [b, d]]) {
      const key = pairKey(left, right, count);
      opponentCost += opponents[key];
      if (record) opponents[key]++;
    }
  }
  return { partnerRepeats, opponentCost };
}

function comparePairings(left, right) {
  return left.partnerRepeats - right.partnerRepeats || left.opponentCost - right.opponentCost;
}

function rotationAttempt(count, courts, slots, random) {
  const players = Array.from({ length: count }, (_, index) => index);
  const activeCount = Math.min(courts, Math.floor(count / 4)) * 4;
  const partners = new Uint16Array(count * count);
  const opponents = new Uint16Array(count * count);
  const played = new Uint16Array(count);
  const lastPlayed = new Int16Array(count).fill(-1);
  const rounds = [];
  let partnerRepeats = 0;
  let opponentCost = 0;
  let longestRest = 0;

  for (let round = 0; round < slots; round++) {
    let bestLineup;
    let bestCost;

    for (let attempt = 0; attempt < 28; attempt++) {
      const available = shuffled(players, random).sort((left, right) =>
        played[left] - played[right] || lastPlayed[left] - lastPlayed[right]
      );
      const lineup = shuffled(available.slice(0, activeCount), random);
      const lineupCost = evaluateLineup(lineup, count, partners, opponents);
      if (!bestCost || comparePairings(lineupCost, bestCost) < 0) {
        bestLineup = lineup;
        bestCost = lineupCost;
        if (bestCost.partnerRepeats === 0 && bestCost.opponentCost === 0) break;
      }
    }

    evaluateLineup(bestLineup, count, partners, opponents, true);
    partnerRepeats += bestCost.partnerRepeats;
    opponentCost += bestCost.opponentCost;
    const matches = [];
    for (let index = 0; index < bestLineup.length; index += 4) {
      const [a, b, c, d] = bestLineup.slice(index, index + 4);
      matches.push([[a, b], [c, d]]);
    }
    for (const player of bestLineup) {
      longestRest = Math.max(longestRest, round - lastPlayed[player] - 1);
      played[player]++;
      lastPlayed[player] = round;
    }
    rounds.push(matches);
  }

  for (const last of lastPlayed) longestRest = Math.max(longestRest, slots - 1 - last);
  return { rounds, longestRest, partnerRepeats, opponentCost };
}

function standardRotation(count, courts, slots) {
  if (count === 5 && courts === 1 && slots === 5) {
    // Hold one player out and rotate the other four. The two partner
    // distances modulo five cover all ten partnerships across five rounds.
    return Array.from({ length: 5 }, (_, round) => [
      [[(round + 1) % 5, (round + 4) % 5], [(round + 2) % 5, (round + 3) % 5]],
    ]);
  }
  if (count === 7 && courts === 1 && slots === 7) {
    // The resting positions 2, 4 and 6 are never consecutive, even at the wrap.
    return Array.from({ length: 7 }, (_, round) => [
      [[round, (round + 1) % 7], [(round + 3) % 7, (round + 5) % 7]],
    ]);
  }
  if (count === 8 && courts === 2 && slots <= 7) {
    // A cyclic whist draw: hold player 7 fixed and rotate indices 0–6.
    // Across all seven rounds each pair partners once and opposes twice.
    const firstRound = [[[7, 0], [1, 3]], [[2, 6], [4, 5]]];
    return Array.from({ length: slots }, (_, round) =>
      firstRound.map(match => match.map(team =>
        team.map(player => player === 7 ? player : (player + round) % 7))));
  }
  return null;
}

export function makeRotation(count, courts, slots, random = Math.random) {
  const standard = standardRotation(count, courts, slots);
  if (standard) return standard;

  let best;
  const minimumRest = Math.min(courts, Math.floor(count / 4)) * 4 === count ? 0 : 1;
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = rotationAttempt(count, courts, slots, random);
    if (!best || (candidate.longestRest - best.longestRest || comparePairings(candidate, best)) < 0) {
      best = candidate;
    }
    if (best.longestRest === minimumRest && best.partnerRepeats === 0 && best.opponentCost === 0) break;
  }
  return best.rounds;
}

export function checkRotation(rounds, count) {
  const players = Array.from({ length: count }, () => ({ played: 0, sitOuts: 0, longestRest: 0 }));
  const streaks = Array(count).fill(0);
  const partnerships = new Map();
  let partnerSlots = 0;

  for (const round of rounds) {
    const active = new Set();
    for (const match of round.matches) {
      for (const [left, right] of match) {
        active.add(left);
        active.add(right);
        const key = pairKey(left, right, count);
        partnerships.set(key, (partnerships.get(key) ?? 0) + 1);
        partnerSlots++;
      }
    }
    for (const [index, player] of players.entries()) {
      if (active.has(index)) {
        player.played++;
        streaks[index] = 0;
      } else {
        player.sitOuts++;
        player.longestRest = Math.max(player.longestRest, ++streaks[index]);
      }
    }
  }
  const repeatedPartners = [...partnerships.entries()]
    .filter(([, times]) => times > 1)
    .sort(([keyA, timesA], [keyB, timesB]) => timesB - timesA || keyA - keyB)
    .map(([key, times]) => ({ players: [Math.floor(key / count), key % count], times }));
  const repeatCount = partnerSlots - partnerships.size;
  const possiblePairs = count * (count - 1) / 2;
  const minimumRepeats = Math.max(0, partnerSlots - possiblePairs,
    ...players.map(player => player.played - (count - 1)));
  return { players, repeatedPartners, repeatCount, partnerSlots, possiblePairs, minimumRepeats };
}

export function seededRandom(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function createSchedule({ names, mode, courts, total, match, pause, start }, random = Math.random) {
  const available = slotsInBooking(total, match, pause);
  const matches = mode === 'rotation'
    ? makeRotation(names.length, courts, available, random)
    : makeRoundRobin(names.length, courts);
  const counts = Array(names.length).fill(0);
  const rounds = matches.map((games, index) => {
    const active = new Set(games.flat(2));
    for (const player of active) counts[player]++;
    return {
      matches: games,
      resting: names.map((_, player) => player).filter(player => !active.has(player)),
      start: start + index * (match + pause),
      end: start + index * (match + pause) + match,
    };
  });
  return {
    rounds,
    counts,
    matchCount: matches.reduce((sum, games) => sum + games.length, 0),
    duration: (rounds.at(-1)?.end ?? start) - start,
    rotationCheck: mode === 'rotation' ? checkRotation(rounds, names.length) : null,
  };
}

export function formatTime(minutes) {
  const hours = Math.floor((minutes % 1440) / 60);
  const time = [hours, minutes % 60].map(value => String(value).padStart(2, '0')).join(':');
  const days = Math.floor(minutes / 1440);
  return days ? `${time} (+${days} d)` : time;
}
