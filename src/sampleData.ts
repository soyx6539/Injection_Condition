import type { InjectionSheet } from './types';
import { syncTotalCT } from './cycleTime';

export const c = (v: string | number | undefined) => ({ v: v == null ? '' : String(v) });

export function createSampleSheet(): InjectionSheet {
  const inject = [
    ['1차', '55.0', '145.0', '49.0', '—', '—', '—'],
    ['2차', '45.0', '140.0', '30.5', '—', '—', '—'],
    ['3차', '35.0', '135.0', '18.0', '—', '—', '—'],
    ['4차', '25.0', '130.0', '8.5', '—', '—', '—'],
    ['5차', '15.0', '125.0', '3.0', '—', '—', '—'],
  ].map(([stage, speed, pressure, distance, volume, weight, rp]) => ({
    stage,
    speed: c(speed),
    pressure: c(pressure),
    distance: c(distance),
    volume: c(volume),
    weight: c(weight),
    resinPressure: c(rp),
  }));

  const hold = [
    ['1차', '40.0', '50.0', '5.00', '95.0'],
    ['2차', '30.0', '45.0', '3.00', '90.0'],
    ['3차', '20.0', '40.0', '2.00', '85.0'],
  ].map(([stage, speed, pressure, time, rp]) => ({
    stage,
    speed: c(speed),
    pressure: c(pressure),
    time: c(time),
    resinPressure: c(rp),
  }));

  const meteringRows = [
    ['1차', '40.0', '65.0', '10.0', '—', '—'],
    ['2차', '35.0', '45.0', '9.0', '—', '—'],
    ['3차', '30.0', '30.0', '8.0', '—', '—'],
    ['4차', '25.0', '15.0', '7.0', '—', '—'],
  ].map(([stage, speed, distance, bp, volume, weight]) => ({
    stage,
    speed: c(speed),
    distance: c(distance),
    backPressure: c(bp),
    volume: c(volume),
    weight: c(weight),
  }));

  const heaterDefs = [
    ['장노즐', '20.0'],
    ['노즐', '25.0'],
    ['히터1', '210.0'],
    ['히터2', '215.0'],
    ['히터3', '220.0'],
    ['히터4', '220.0'],
    ['유온', '—'],
    ['호퍼입구', '—'],
  ];
  const heaters = heaterDefs.map(([name, set]) => ({
    name,
    used: c(name === '유온' || name === '호퍼입구' ? '미사용' : '사용'),
    currentTemp: c(name === '유온' || name === '호퍼입구' ? '—' : set),
    setTemp: c(set),
    deviation: c('0.0'),
  }));

  const gates = Array.from({ length: 16 }, (_, i) => ({
    no: `${i + 1}번`,
    select: c(i === 0 ? 'A' : i === 1 ? 'B' : 'No'),
    delayTime: c(i < 2 ? '0.50' : '—'),
    actionTime: c(i < 2 ? '2.00' : '—'),
  }));

  const usedZones: Array<[string, string, string]> = [
    ['001', '280.0', '45.0'],
    ['002', '285.0', '48.0'],
    ['003', '285.0', '47.0'],
    ['004', '290.0', '50.0'],
    ['005', '290.0', '49.0'],
    ['006', '295.0', '52.0'],
    ['007', '295.0', '51.0'],
  ];
  const hotRunner = Array.from({ length: 24 }, (_, i) => {
    const no = String(i + 1).padStart(3, '0');
    const used = usedZones.find(([z]) => z === no);
    return {
      no,
      used: c(used ? '사용' : 'TC.Op'),
      setTemp: c(used ? used[1] : '—'),
      currentTemp: c(used ? used[1] : '—'),
      output: c(used ? used[2] : '—'),
      current: c(used ? '3.2' : '—'),
    };
  });

  return syncTotalCT({
    basic: {
      mold: c('M224-034'),
      totalCT: c(''),
      resin: c('ABS'),
      color: c(''),
      grade: c(''),
      closeTime: c(''),
      injectTime: c('5.00'),
      holdSwitch: c('위치'),
      holdSwitchPressure: c('50.0'),
      coolingTime: c('40.00'),
      ejectTime: c(''),
      openTime: c(''),
      cushion: c('10.8'),
    },
    inject,
    hold,
    metering: {
      forceRetract1: c('10.0'),
      forceRetract2: c('5.0'),
      rows: meteringRows,
      screwRpm: c('120'),
      param1: c('계량완료감도: 0.5'),
      param2: c('계량시간: 18.0 sec'),
      param3: c('스크류후퇴: 0.8 mm'),
    },
    heaters,
    gates,
    hotRunner,
  });
}

export function emptySheet(): InjectionSheet {
  const s = createSampleSheet();
  const blank = (o: { v: string }) => ({ v: '' });
  s.basic = {
    mold: blank(s.basic.mold),
    totalCT: blank(s.basic.totalCT),
    resin: blank(s.basic.resin),
    color: blank(s.basic.color),
    grade: blank(s.basic.grade),
    closeTime: blank(s.basic.closeTime),
    injectTime: blank(s.basic.injectTime),
    holdSwitch: blank(s.basic.holdSwitch),
    holdSwitchPressure: blank(s.basic.holdSwitchPressure),
    coolingTime: blank(s.basic.coolingTime),
    ejectTime: blank(s.basic.ejectTime),
    openTime: blank(s.basic.openTime),
    cushion: blank(s.basic.cushion),
  };
  s.inject = s.inject.map((r) => ({
    stage: r.stage,
    speed: blank(r.speed),
    pressure: blank(r.pressure),
    distance: blank(r.distance),
    volume: blank(r.volume),
    weight: blank(r.weight),
    resinPressure: blank(r.resinPressure),
  }));
  s.hold = s.hold.map((r) => ({
    stage: r.stage,
    speed: blank(r.speed),
    pressure: blank(r.pressure),
    time: blank(r.time),
    resinPressure: blank(r.resinPressure),
  }));
  s.metering = {
    forceRetract1: c(''),
    forceRetract2: c(''),
    rows: s.metering.rows.map((r) => ({
      stage: r.stage,
      speed: blank(r.speed),
      distance: blank(r.distance),
      backPressure: blank(r.backPressure),
      volume: blank(r.volume),
      weight: blank(r.weight),
    })),
    screwRpm: c(''),
    param1: c(''),
    param2: c(''),
    param3: c(''),
  };
  s.heaters = s.heaters.map((h) => ({
    name: h.name,
    used: blank(h.used),
    currentTemp: blank(h.currentTemp),
    setTemp: blank(h.setTemp),
    deviation: blank(h.deviation),
  }));
  s.gates = s.gates.map((g) => ({
    no: g.no,
    select: blank(g.select),
    delayTime: blank(g.delayTime),
    actionTime: blank(g.actionTime),
  }));
  s.hotRunner = s.hotRunner.map((z) => ({
    no: z.no,
    used: blank(z.used),
    setTemp: blank(z.setTemp),
    currentTemp: blank(z.currentTemp),
    output: blank(z.output),
    current: blank(z.current),
  }));
  return syncTotalCT(s);
}
