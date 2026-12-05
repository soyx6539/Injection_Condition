import type { InjectionSheet } from './types';

const secondsFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function parseCycleSeconds(time?: string) {
  const text = time?.trim();
  const seconds = Number(text);
  return text && Number.isFinite(seconds) ? seconds : undefined;
}

export function calculateCycleTime({ basic, hold }: InjectionSheet) {
  const holdOverride = basic.holdTimeOverride?.v.trim();
  const holdTimes = holdOverride
    ? [parseCycleSeconds(holdOverride)]
    : [0, 1, 2].map((index) => parseCycleSeconds(hold[index]?.time.v));
  const times = [
    parseCycleSeconds(basic.closeTime?.v),
    parseCycleSeconds(basic.injectTime.v),
    ...holdTimes,
    parseCycleSeconds(basic.coolingTime.v),
    parseCycleSeconds(basic.ejectTime?.v),
    parseCycleSeconds(basic.openTime?.v),
  ];
  const allTimesEntered = times.every((time) => time !== undefined);

  return {
    value: allTimesEntered ? secondsFormat.format(times.reduce((sum, time) => sum + time, 0)) : '',
    hasMissingTime: !allTimesEntered,
    hasMissingHoldTime: holdTimes.includes(undefined),
    holdSeconds: holdTimes.some((time) => time !== undefined)
      ? holdTimes.reduce<number>((sum, time) => sum + (time ?? 0), 0)
      : undefined,
  };
}

export function syncTotalCT(sheet: InjectionSheet): InjectionSheet {
  if (sheet.totalCTSource === 'auto' || !sheet.basic.totalCT?.v.trim()) {
    const { value } = calculateCycleTime(sheet);
    sheet.basic.totalCT = { v: value };
    sheet.totalCTSource = 'auto';
  }
  return sheet;
}
