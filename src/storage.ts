import type { HistoryEntry, ReportPhoto } from './types';
import { syncTotalCT } from './cycleTime';

const HISTORY_KEY = 'inj-sheet-history-v1';
const AI_KEY = 'inj-sheet-ai-key';
const AI_PROVIDER = 'inj-sheet-ai-provider';

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry: HistoryEntry) => {
      const { basic } = entry.sheet;
      return {
        ...entry,
        sheet: syncTotalCT({
          ...entry.sheet,
          basic: {
            ...basic,
            totalCT: basic.totalCT ?? { v: '' },
            color: basic.color ?? { v: '' },
            grade: basic.grade ?? { v: '' },
            closeTime: basic.closeTime ?? { v: '' },
            ejectTime: basic.ejectTime ?? { v: '' },
            openTime: basic.openTime ?? { v: '' },
          },
        }),
      };
    });
  } catch {
    return [];
  }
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

const REPORT_KEY = 'trial-report-history-v1';

export interface TrialHistoryEntry {
  id: string;
  key: string;
  mold: string;
  tryStage: string;
  savedAt: string;
  report: string;
}

export interface StoredTrialReport {
  modelName?: string;
  partName?: string;
  codeNo?: string;
  tryStage: string;
  date: string;
  photos: ReportPhoto[];
}

export function parseStoredReport(entry: TrialHistoryEntry): StoredTrialReport | null {
  try {
    const parsed = JSON.parse(entry.report);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.photos)) return parsed as StoredTrialReport;
    return null;
  } catch {
    return null;
  }
}

export function loadReportHistory(): TrialHistoryEntry[] {
  try {
    const raw = localStorage.getItem(REPORT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReportHistory(report: unknown, mold: string, tryStage: string): TrialHistoryEntry[] {
  const moldName = mold.trim() || '미지정';
  const key = `${moldName}-${tryStage}`;
  const list = loadReportHistory().filter((e) => e.key !== key);
  const entry: TrialHistoryEntry = {
    id: `${key}-${Date.now()}`,
    key,
    mold: moldName,
    tryStage,
    savedAt: new Date().toISOString(),
    report: JSON.stringify(report),
  };
  const next = [entry, ...list].slice(0, 30);
  try {
    localStorage.setItem(REPORT_KEY, JSON.stringify(next));
  } catch {
    // 용량 초과 시 가장 오래된 항목부터 절반 제거 후 재시도
    const trimmed = next.slice(0, Math.max(1, Math.floor(next.length / 2)));
    localStorage.setItem(REPORT_KEY, JSON.stringify(trimmed));
    return trimmed;
  }
  return next;
}

export function deleteReportHistory(id: string): TrialHistoryEntry[] {
  const next = loadReportHistory().filter((e) => e.id !== id);
  localStorage.setItem(REPORT_KEY, JSON.stringify(next));
  return next;
}
