import { parseBracket, serializeBracket } from './bracket.js?v=3831ba4204a8';

export const bracketStorageKey = 'matchrounds-tournaments-v1';

export function readBrackets(storage = localStorage) {
  const raw = storage.getItem(bracketStorageKey);
  if (raw === null) return [];
  let files;
  try { files = JSON.parse(raw); } catch {
    throw new Error('Saved tournaments could not be read. Download your saved data before clearing it.');
  }
  if (!Array.isArray(files)) throw new Error('Saved tournaments use an unreadable format.');
  return files.map(parseBracket);
}

export function saveBracket(tournament, storage = localStorage) {
  const entries = readBrackets(storage);
  const checked = parseBracket(serializeBracket(tournament));
  const next = [checked, ...entries.filter(entry => entry.id !== checked.id)];
  storage.setItem(bracketStorageKey, JSON.stringify(next.map(serializeBracket)));
}

export function deleteBracket(id, storage = localStorage) {
  const next = readBrackets(storage).filter(entry => entry.id !== id);
  storage.setItem(bracketStorageKey, JSON.stringify(next.map(serializeBracket)));
}
