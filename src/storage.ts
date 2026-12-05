import type { InjectionSheet, HistoryEntry } from './types';

const HISTORY_KEY = 'inj-sheet-history-v1';
const AI_KEY = 'inj-sheet-ai-key';
const AI_PROVIDER = 'inj-sheet-ai-provider';

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryEntry(mold: string, sheet: InjectionSheet): HistoryEntry[] {
  const moldName = mold.trim() || '미지정';
  const list = loadHistory().filter((e) => e.mold !== moldName);
  const entry: HistoryEntry = {
    id: `${moldName}-${Date.now()}`,
    mold: moldName,
    savedAt: new Date().toISOString(),
    sheet: { ...sheet, savedAt: new Date().toISOString() },
  };
  const next = [entry, ...list].slice(0, 50);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function deleteHistoryEntry(id: string): HistoryEntry[] {
  const next = loadHistory().filter((e) => e.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  return next;
}

export function getAiKey(): string {
  return localStorage.getItem(AI_KEY) || '';
}

export function setAiKey(key: string) {
  if (key) localStorage.setItem(AI_KEY, key);
  else localStorage.removeItem(AI_KEY);
}

export function getAiProvider(): 'gemini' | 'openai' {
  return (localStorage.getItem(AI_PROVIDER) as 'gemini' | 'openai') || 'gemini';
}

export function setAiProvider(p: 'gemini' | 'openai') {
  localStorage.setItem(AI_PROVIDER, p);
}
