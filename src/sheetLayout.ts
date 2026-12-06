export const RESIN_OPTIONS = ['ABS', 'PP', 'PC', 'PMMA', 'POM', 'PA'];
export const GATE_MODES = ['A', 'B', 'C'];
export const HOT_RUNNER_USED_OPTIONS = ['사용', '미사용'];
export const HOT_RUNNER_ZONES_PER_COLUMN = 12;
export const CYCLE_TIME_FIELDS = [
  ['형폐', 'closeTime'],
  ['사출', 'injectTime'],
  ['보압', 'hold'],
  ['냉각', 'coolingTime'],
  ['형개', 'openTime'],
  ['취출', 'ejectTime'],
] as const;

export function isVisibleHeater(name: string) {
  const compactName = name.replace(/\s+/g, '');
  return compactName !== '유온' && compactName !== '호퍼입구';
}

export function getGateMode(value: string) {
  const mode = value.trim().toUpperCase().replace(/\s*TYPE$/, '');
  return GATE_MODES.includes(mode) ? mode : '';
}

export function getGateStatus(value: string, delayTime: string, actionTime: string) {
  if (getGateMode(value)) return '사용 중';

  const hasZeroTime = [delayTime, actionTime].some((time) => time.trim() !== '' && Number(time) === 0);
  return hasZeroTime ? '미사용' : '—';
}
