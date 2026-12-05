import { useState } from 'react';
import type { InjectionSheet, NamePlateInfo } from '../types';
import { EditableCellText, RowCell } from './EditableCell';
import { CollapsibleSection } from './CollapsibleSection';
import { Info, Syringe, Scale, Thermometer, DoorOpen, Flame } from 'lucide-react';
import { NamePlateScanner } from './NamePlateScanner';

interface Props {
  sheet: InjectionSheet;
  update: (fn: (draft: InjectionSheet) => void) => void;
  namePlate: NamePlateInfo;
  onNamePlateChange: (info: NamePlateInfo) => void;
  showToast: (message: string) => void;
}

interface HotRunnerProps {
  sheet: InjectionSheet;
  update: (fn: (draft: InjectionSheet) => void) => void;
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="whitespace-nowrap px-1.5 py-2 text-[11px] font-semibold text-slate-500">
      {children}
    </th>
  );
}

export function SheetView({ sheet, update, namePlate, onNamePlateChange, showToast }: Props) {
  return (
    <div className="space-y-3">
      <CollapsibleSection title="기본정보" icon={<Info size={18} className="text-blue-600" />} defaultOpen>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['금형데이터', 'mold'],
              ['수지', 'resin'],
              ['사출시간(sec)', 'injectTime'],
              ['보압전환', 'holdSwitch'],
              ['보압절환압력(bar)', 'holdSwitchPressure'],
              ['냉각시간(sec)', 'coolingTime'],
              ['쿠션 기준 위치(mm)', 'cushion'],
            ] as Array<[string, keyof InjectionSheet['basic']]>
          ).map(([label, key]) => (
            <div key={key} className="rounded-xl bg-slate-50 px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">{label}</div>
              <EditableCellText
                value={sheet.basic[key].v}
                onChange={(v) => update((d) => {
                  d.basic[key] = { v };
                })}
                align="left"
              />
            </div>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="사출 (1~5차) & 보압 (1~3차)" icon={<Syringe size={18} className="text-blue-600" />} defaultOpen>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <Th>차수</Th><Th>속도(%)</Th><Th>압력(bar)</Th><Th>거리(mm)</Th><Th>체적</Th><Th>중량</Th><Th>수지압력</Th>
              </tr>
            </thead>
            <tbody>
              {sheet.inject.map((r, i) => (
                <tr key={r.stage} className="odd:bg-slate-50/60">
                  <td className="border-b border-slate-100 px-1.5 py-1 text-[12px] font-semibold text-blue-700">{r.stage}</td>
                  <RowCell value={r.speed.v} onChange={(v) => update((d) => { d.inject[i].speed = { v }; })} />
                  <RowCell value={r.pressure.v} onChange={(v) => update((d) => { d.inject[i].pressure = { v }; })} />
                  <RowCell value={r.distance.v} onChange={(v) => update((d) => { d.inject[i].distance = { v }; })} />
                  <RowCell value={r.volume.v} onChange={(v) => update((d) => { d.inject[i].volume = { v }; })} />
                  <RowCell value={r.weight.v} onChange={(v) => update((d) => { d.inject[i].weight = { v }; })} />
                  <RowCell value={r.resinPressure.v} onChange={(v) => update((d) => { d.inject[i].resinPressure = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 overflow-x-auto">
          <div className="mb-1.5 text-[12px] font-semibold text-slate-600">보압</div>
          <table className="w-full min-w-[340px] border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <Th>차수</Th><Th>속도(%)</Th><Th>압력(bar)</Th><Th>시간(sec)</Th><Th>수지압력</Th>
              </tr>
            </thead>
            <tbody>
              {sheet.hold.map((r, i) => (
                <tr key={r.stage} className="odd:bg-slate-50/60">
                  <td className="border-b border-slate-100 px-1.5 py-1 text-[12px] font-semibold text-blue-700">{r.stage}</td>
                  <RowCell value={r.speed.v} onChange={(v) => update((d) => { d.hold[i].speed = { v }; })} />
                  <RowCell value={r.pressure.v} onChange={(v) => update((d) => { d.hold[i].pressure = { v }; })} />
                  <RowCell value={r.time.v} onChange={(v) => update((d) => { d.hold[i].time = { v }; })} />
                  <RowCell value={r.resinPressure.v} onChange={(v) => update((d) => { d.hold[i].resinPressure = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="계량 & 강제후퇴" icon={<Scale size={18} className="text-blue-600" />}>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">강제후퇴 1</div>
            <EditableCellText value={sheet.metering.forceRetract1.v} onChange={(v) => update((d) => { d.metering.forceRetract1 = { v }; })} align="left" />
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">강제후퇴 2</div>
            <EditableCellText value={sheet.metering.forceRetract2.v} onChange={(v) => update((d) => { d.metering.forceRetract2 = { v }; })} align="left" />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[380px] border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <Th>차수</Th><Th>속도(%)</Th><Th>거리(mm)</Th><Th>배압(bar)</Th><Th>체적</Th><Th>중량</Th>
              </tr>
            </thead>
            <tbody>
              {sheet.metering.rows.map((r, i) => (
                <tr key={r.stage} className="odd:bg-slate-50/60">
                  <td className="border-b border-slate-100 px-1.5 py-1 text-[12px] font-semibold text-blue-700">{r.stage}</td>
                  <RowCell value={r.speed.v} onChange={(v) => update((d) => { d.metering.rows[i].speed = { v }; })} />
                  <RowCell value={r.distance.v} onChange={(v) => update((d) => { d.metering.rows[i].distance = { v }; })} />
                  <RowCell value={r.backPressure.v} onChange={(v) => update((d) => { d.metering.rows[i].backPressure = { v }; })} />
                  <RowCell value={r.volume.v} onChange={(v) => update((d) => { d.metering.rows[i].volume = { v }; })} />
                  <RowCell value={r.weight.v} onChange={(v) => update((d) => { d.metering.rows[i].weight = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 space-y-2">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">스크류 회전수</div>
            <EditableCellText value={sheet.metering.screwRpm.v} onChange={(v) => update((d) => { d.metering.screwRpm = { v }; })} align="left" />
          </div>
          {(['param1', 'param2', 'param3'] as const).map((k, i) => (
            <div key={k} className="rounded-xl bg-slate-50 px-3 py-2">
              <div className="text-[11px] font-medium text-slate-500">계량 매개변수 {i + 1}</div>
              <EditableCellText value={sheet.metering[k].v} onChange={(v) => update((d) => { d.metering[k] = { v }; })} align="left" />
            </div>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="히터 온도" icon={<Thermometer size={18} className="text-blue-600" />}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[380px] border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <Th>구분</Th><Th>사용</Th><Th>현재온도</Th><Th>설정온도</Th><Th>오차</Th>
              </tr>
            </thead>
            <tbody>
              {sheet.heaters.map((h, i) => (
                <tr key={h.name} className="odd:bg-slate-50/60">
                  <td className="border-b border-slate-100 px-1.5 py-1 text-[12px] font-semibold text-slate-700">{h.name}</td>
                  <RowCell value={h.used.v} onChange={(v) => update((d) => { d.heaters[i].used = { v }; })} />
                  <RowCell value={h.currentTemp.v} onChange={(v) => update((d) => { d.heaters[i].currentTemp = { v }; })} />
                  <RowCell value={h.setTemp.v} onChange={(v) => update((d) => { d.heaters[i].setTemp = { v }; })} />
                  <RowCell value={h.deviation.v} onChange={(v) => update((d) => { d.heaters[i].deviation = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="사출게이트 (1~16번)" icon={<DoorOpen size={18} className="text-blue-600" />}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[320px] border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <Th>번호</Th><Th>사용선택</Th><Th>지연시간(sec)</Th><Th>동작시간(sec)</Th>
              </tr>
            </thead>
            <tbody>
              {sheet.gates.map((g, i) => (
                <tr key={g.no} className="odd:bg-slate-50/60">
                  <td className="border-b border-slate-100 px-1.5 py-1 text-[12px] font-semibold text-slate-700">{g.no}</td>
                  <RowCell value={g.select.v} onChange={(v) => update((d) => { d.gates[i].select = { v }; })} />
                  <RowCell value={g.delayTime.v} onChange={(v) => update((d) => { d.gates[i].delayTime = { v }; })} />
                  <RowCell value={g.actionTime.v} onChange={(v) => update((d) => { d.gates[i].actionTime = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <HotRunnerSection sheet={sheet} update={update} />
      <NamePlateScanner value={namePlate} onChange={onNamePlateChange} showToast={showToast} />
    </div>
  );
}

function HotRunnerSection({ sheet, update }: HotRunnerProps) {
  const [showUnused, setShowUnused] = useState(false);
  const used = sheet.hotRunner.filter((z) => z.used.v === '사용');
  const unused = sheet.hotRunner.filter((z) => z.used.v !== '사용');

  const zoneRow = (z: typeof sheet.hotRunner[number]) => {
    const i = sheet.hotRunner.indexOf(z);
    return (
      <tr key={z.no} className="odd:bg-slate-50/60">
        <td className="border-b border-slate-100 px-1.5 py-1 text-[12px] font-semibold text-blue-700">{z.no}</td>
        <RowCell value={z.used.v} onChange={(v) => update((d) => { d.hotRunner[i].used = { v }; })} />
        <RowCell value={z.setTemp.v} onChange={(v) => update((d) => { d.hotRunner[i].setTemp = { v }; })} />
        <RowCell value={z.currentTemp.v} onChange={(v) => update((d) => { d.hotRunner[i].currentTemp = { v }; })} />
        <RowCell value={z.output.v} onChange={(v) => update((d) => { d.hotRunner[i].output = { v }; })} />
        <RowCell value={z.current.v} onChange={(v) => update((d) => { d.hotRunner[i].current = { v }; })} />
      </tr>
    );
  };

  return (
    <CollapsibleSection title={`핫러너 (24존 · 사용 ${used.length}존)`} icon={<Flame size={18} className="text-blue-600" />}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[380px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-200">
              <Th>존</Th><Th>사용</Th><Th>설정온도</Th><Th>현재온도</Th><Th>출력(%)</Th><Th>전류(A)</Th>
            </tr>
          </thead>
          <tbody>{used.map(zoneRow)}</tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() => setShowUnused((s) => !s)}
        className="mt-3 w-full rounded-xl border border-dashed border-slate-300 py-2.5 text-[13px] font-medium text-slate-500 transition-colors hover:border-blue-400 hover:text-blue-600"
      >
        {showUnused ? '미사용 존 접기' : `미사용 존 (TC.Op) ${unused.length}개 펼쳐보기`}
      </button>
      {showUnused && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[380px] border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200">
                <Th>존</Th><Th>사용</Th><Th>설정온도</Th><Th>현재온도</Th><Th>출력(%)</Th><Th>전류(A)</Th>
              </tr>
            </thead>
            <tbody>{unused.map(zoneRow)}</tbody>
          </table>
        </div>
      )}
    </CollapsibleSection>
  );
}
