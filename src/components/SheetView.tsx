import type { InjectionSheet } from '../types';
import { calculateCycleTime, parseCycleSeconds } from '../cycleTime';
import { EditableCellText, RowCell } from './EditableCell';
import { CollapsibleSection } from './CollapsibleSection';
import { Info, Syringe, Scale, Thermometer, DoorOpen, Flame, Timer } from 'lucide-react';

const RESIN_OPTIONS = ['ABS', 'PP', 'PC', 'PMMA', 'POM', 'PA'];
const GATE_MODES = ['A', 'B', 'C'];
const HOT_RUNNER_USED_OPTIONS = ['사용', '미사용'];
const TABLE_SELECT_CLASS = 'w-full min-w-0 cursor-pointer appearance-none rounded bg-transparent px-1 py-1 text-center text-[12px] text-slate-800 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-[#dbe6ff]';
const TABLE_SELECT_CAPTURE_CLASS = 'px-1 py-1 text-center text-[12px] text-slate-800';
const CYCLE_TIME_FIELDS = [
  ['형폐', 'closeTime'],
  ['사출', 'injectTime'],
  ['보압', 'hold'],
  ['냉각', 'coolingTime'],
  ['형개', 'openTime'],
  ['취출', 'ejectTime'],
] as const;
const FIELD_LAYOUT_CLASS = 'cad-field min-w-0 rounded-md px-2 py-2';
const FIELD_CLASS = FIELD_LAYOUT_CLASS;
const MISSING_TIME_FIELD_CLASS = `${FIELD_LAYOUT_CLASS} bg-pink-100 ring-1 ring-inset ring-pink-300`;
const LABEL_CLASS = 'text-[11px] font-semibold text-slate-500';
const ICON_CLASS = 'text-[#1D4ED8]';
const secondsFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatBasicTime(value: string) {
  const seconds = parseCycleSeconds(value);
  return seconds === undefined ? value.trim() : secondsFormat.format(seconds);
}

function getGateMode(value: string) {
  const mode = value.trim().toUpperCase().replace(/\s*TYPE$/, '');
  return GATE_MODES.includes(mode) ? mode : '';
}

function getGateStatus(value: string, delayTime: string, actionTime: string) {
  if (getGateMode(value)) return '사용 중';

  const hasZeroTime = [delayTime, actionTime].some((time) => time.trim() !== '' && Number(time) === 0);
  return hasZeroTime ? '미사용' : '—';
}

interface Props {
  sheet: InjectionSheet;
  update: (fn: (draft: InjectionSheet) => void) => void;
  /** 이미지 저장용: 접힌 섹션까지 모두 펼쳐서 캡처한다. */
  forceOpen?: boolean;
  /** AI 자동 채우기 직후: 접혀 있던 섹션까지 모두 펼친다(값이 바뀔 때마다). */
  expandSignal?: number;
  /** 이미지 저장용: 네이티브 select는 캡처에 글자가 깨지므로 값만 글자로 그린다. */
  captureMode?: boolean;
}

interface HotRunnerProps {
  sheet: InjectionSheet;
  update: (fn: (draft: InjectionSheet) => void) => void;
  forceOpen?: boolean;
  expandSignal?: number;
  captureMode?: boolean;
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="whitespace-nowrap px-1.5 py-2 text-[11px] font-bold text-[#1E293B]">
      {children}
    </th>
  );
}

function TableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead>
      <tr className="border-b border-[#94a3b8]">{children}</tr>
    </thead>
  );
}

export function SheetView({ sheet, update, forceOpen = false, captureMode = false, expandSignal = 0 }: Props) {
  const resin = sheet.basic.resin.v;
  const totalCT = (sheet.basic.totalCT ?? { v: '' }).v;
  const { hasMissingTime, hasMissingHoldTime, holdSeconds } = calculateCycleTime(sheet);
  const holdOverride = sheet.basic.holdTimeOverride?.v;
  const holdTime = holdOverride?.trim() ? holdOverride : String(holdSeconds ?? '');

  return (
    <div className="space-y-3">
      <CollapsibleSection
        forceOpen={forceOpen} expandSignal={expandSignal}
        title={<>수지 정보 <span className="text-xs font-semibold text-slate-400">(수동 입력)</span></>}
        icon={<Info size={18} className={ICON_CLASS} />}
        defaultOpen
      >
        <div className="grid grid-cols-3 gap-2">
          <div className={FIELD_CLASS}>
            <div className={LABEL_CLASS}>수지</div>
            {captureMode ? (
              <div className="px-1 py-1 text-[12px] font-semibold text-[#1E293B]">{resin || '—'}</div>
            ) : (
              <select
                aria-label="수지"
                value={resin}
                onChange={(event) => {
                  const v = event.currentTarget.value;
                  update((d) => { d.basic.resin = { v }; });
                }}
                className="w-full rounded bg-transparent px-1 py-1 text-[12px] font-semibold text-[#1E293B] hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-[#dbe6ff]"
              >
                <option value="" disabled>선택</option>
                {resin && !RESIN_OPTIONS.includes(resin) && <option value={resin} disabled>{resin}</option>}
                {RESIN_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            )}
          </div>
          {([['Grade', 'grade'], ['Color', 'color']] as const).map(([label, key]) => (
            <div key={key} className={FIELD_CLASS}>
              <div className={LABEL_CLASS}>{label}</div>
              <EditableCellText value={(sheet.basic[key] ?? { v: '' }).v} onChange={(v) => update((d) => { d.basic[key] = { v }; })} />
            </div>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        forceOpen={forceOpen} expandSignal={expandSignal}
        title="Cycle Time"
        icon={<Timer size={18} className={ICON_CLASS} />}
        defaultOpen
      >
        <div className="cad-readout mb-2 w-52 max-w-full rounded-md px-2.5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <div className={`${LABEL_CLASS} text-[#1E293B]`}>Total C/T(sec)</div>
            <button
              type="button"
              onClick={() => update((d) => { d.totalCTSource = 'auto'; })}
              disabled={hasMissingTime}
              className="rounded border border-[#bfd0ea] bg-white/70 px-1.5 py-0.5 text-[10.5px] font-bold text-[#1D4ED8] enabled:hover:bg-white disabled:border-slate-200 disabled:text-slate-400"
            >
              자동 계산
            </button>
          </div>
          <div className="mt-0.5">
            <EditableCellText
              value={totalCT}
              variant="display"
              align="left"
              formatDisplay={formatBasicTime}
              onChange={(v) => update((d) => {
                d.basic.totalCT = { v };
                d.totalCTSource = 'manual';
              })}
            />
          </div>
          {hasMissingTime && (
            <p className="mt-1 text-[10px] leading-snug text-slate-500">
              분홍색 시간 칸을 모두 입력하면 자동 계산할 수 있습니다.
              {hasMissingHoldTime && ' 보압은 합계를 직접 입력하거나 아래 표에서 차수별 시간을 입력하세요.'}
            </p>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {CYCLE_TIME_FIELDS.map(([label, key]) => key === 'hold' ? (
            <div key={key} className={hasMissingHoldTime ? MISSING_TIME_FIELD_CLASS : FIELD_CLASS}>
              <div className={LABEL_CLASS}>{label}</div>
              <EditableCellText
                value={holdTime}
                formatDisplay={formatBasicTime}
                onChange={(v) => update((d) => { d.basic.holdTimeOverride = { v }; })}
              />
            </div>
          ) : (
            <div key={key} className={parseCycleSeconds(sheet.basic[key]?.v) === undefined ? MISSING_TIME_FIELD_CLASS : FIELD_CLASS}>
              <div className={LABEL_CLASS}>{label}</div>
              <EditableCellText
                value={(sheet.basic[key] ?? { v: '' }).v}
                formatDisplay={formatBasicTime}
                onChange={(v) => update((d) => { d.basic[key] = { v }; })}
              />
            </div>
          ))}
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        forceOpen={forceOpen} expandSignal={expandSignal}
        title={'사출 (1~5차) & 보압 (1~3차)'}
        icon={<Syringe size={18} className={ICON_CLASS} />}
        defaultOpen
      >
        <div className="overflow-x-auto">
          <table className="cad-table w-full border-collapse">
            <TableHead>
              <Th>차수</Th><Th>속도(%)</Th><Th>압력(bar)</Th><Th>거리(mm)</Th>
            </TableHead>
            <tbody>
              {sheet.inject.map((r, i) => (
                <tr key={r.stage} className="odd:bg-[#f4f7fb]">
                  <td className="border-b border-[#e6ecf3] px-1.5 py-1 text-[12px] font-bold text-[#1D4ED8]">{r.stage}</td>
                  <RowCell value={r.speed.v} onChange={(v) => update((d) => { d.inject[i].speed = { v }; })} />
                  <RowCell value={r.pressure.v} onChange={(v) => update((d) => { d.inject[i].pressure = { v }; })} />
                  <RowCell value={r.distance.v} onChange={(v) => update((d) => { d.inject[i].distance = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-4 overflow-x-auto">
          <div className="mb-1.5 text-[12px] font-bold text-[#1E293B]">보압</div>
          <table className="cad-table w-full border-collapse">
            <TableHead>
              <Th>차수</Th><Th>속도(%)</Th><Th>압력(bar)</Th><Th>시간(sec)</Th>
            </TableHead>
            <tbody>
              {sheet.hold.map((r, i) => (
                <tr key={r.stage} className="odd:bg-[#f4f7fb]">
                  <td className="border-b border-[#e6ecf3] px-1.5 py-1 text-[12px] font-bold text-[#1D4ED8]">{r.stage}</td>
                  <RowCell value={r.speed.v} onChange={(v) => update((d) => { d.hold[i].speed = { v }; })} />
                  <RowCell value={r.pressure.v} onChange={(v) => update((d) => { d.hold[i].pressure = { v }; })} />
                  <RowCell value={r.time.v} onChange={(v) => update((d) => { d.hold[i].time = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection forceOpen={forceOpen} expandSignal={expandSignal} title="계량" icon={<Scale size={18} className={ICON_CLASS} />}>
        <div className="overflow-x-auto">
          <table className="cad-table w-full border-collapse">
            <TableHead>
              <Th>차수</Th><Th>속도(%)</Th><Th>거리(mm)</Th><Th>배압(bar)</Th>
            </TableHead>
            <tbody>
              {sheet.metering.rows.map((r, i) => (
                <tr key={r.stage} className="odd:bg-[#f4f7fb]">
                  <td className="border-b border-[#e6ecf3] px-1.5 py-1 text-[12px] font-bold text-[#1D4ED8]">{r.stage}</td>
                  <RowCell value={r.speed.v} onChange={(v) => update((d) => { d.metering.rows[i].speed = { v }; })} />
                  <RowCell value={r.distance.v} onChange={(v) => update((d) => { d.metering.rows[i].distance = { v }; })} />
                  <RowCell value={r.backPressure.v} onChange={(v) => update((d) => { d.metering.rows[i].backPressure = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={`${FIELD_CLASS} mt-3`}>
          <div className={LABEL_CLASS}>스크류 회전수</div>
          <EditableCellText
            value={sheet.metering.screwRpm.v}
            align="left"
            formatDisplay={(v) => {
              const value = v.trim().replace(/\s*rpm$/i, '');
              return value ? `${value} rpm` : '';
            }}
            onChange={(v) => update((d) => { d.metering.screwRpm = { v }; })}
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection forceOpen={forceOpen} expandSignal={expandSignal} title="히터 온도" icon={<Thermometer size={18} className={ICON_CLASS} />}>
        <div className="overflow-x-auto">
          <table className="cad-table w-full table-fixed border-collapse [&_th]:px-1 [&_td>button]:px-1 [&_td>input]:px-1">
            <colgroup>
              <col className="w-[24%]" />
              <col className="w-[16%]" />
              <col className="w-[22%]" />
              <col className="w-[22%]" />
              <col className="w-[16%]" />
            </colgroup>
            <TableHead>
              <Th>구분</Th><Th>사용</Th><Th>현재온도</Th><Th>설정온도</Th><Th>오차</Th>
            </TableHead>
            <tbody>
              {sheet.heaters.map((h, i) => {
                const name = h.name.replace(/\s+/g, '');
                if (name === '유온' || name === '호퍼입구') return null;

                return (
                  <tr key={h.name} className="odd:bg-[#f4f7fb]">
                    <td className="break-words border-b border-[#e6ecf3] px-1 py-1 text-[12px] font-bold text-slate-700">{h.name}</td>
                    <RowCell value={h.used.v} onChange={(v) => update((d) => { d.heaters[i].used = { v }; })} />
                    <RowCell value={h.currentTemp.v} onChange={(v) => update((d) => { d.heaters[i].currentTemp = { v }; })} />
                    <RowCell value={h.setTemp.v} onChange={(v) => update((d) => { d.heaters[i].setTemp = { v }; })} />
                    <RowCell value={h.deviation.v} onChange={(v) => update((d) => { d.heaters[i].deviation = { v }; })} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <CollapsibleSection forceOpen={forceOpen} expandSignal={expandSignal} title="사출게이트 (1~16번)" icon={<DoorOpen size={18} className={ICON_CLASS} />}>
        <div className="overflow-x-auto">
          <table className="cad-table w-full min-w-[320px] border-collapse">
            <TableHead>
              <Th>번호</Th><Th>사용 여부</Th><Th>Mode</Th><Th>지연시간(sec)</Th><Th>동작시간(sec)</Th>
            </TableHead>
            <tbody>
              {sheet.gates.map((g, i) => (
                <tr key={g.no} className="odd:bg-[#f4f7fb]">
                  <td className="border-b border-[#e6ecf3] px-1.5 py-1 text-[12px] font-bold text-slate-700">{g.no}</td>
                  <td className="whitespace-nowrap border-b border-[#e6ecf3] px-1.5 py-1 text-center text-[12px] text-slate-800">
                    {getGateStatus(g.select.v, g.delayTime.v, g.actionTime.v)}
                  </td>
                  <td className="border-b border-[#e6ecf3] p-0">
                    {captureMode ? (
                      <div className={TABLE_SELECT_CAPTURE_CLASS}>{getGateMode(g.select.v) || '—'}</div>
                    ) : (
                      <select
                        aria-label={`${g.no} Mode`}
                        value={getGateMode(g.select.v)}
                        onChange={(event) => {
                          const v = event.currentTarget.value;
                          update((d) => { d.gates[i].select = { v }; });
                        }}
                        className={TABLE_SELECT_CLASS}
                      >
                        <option value="" aria-label="선택 해제">—</option>
                        {GATE_MODES.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
                      </select>
                    )}
                  </td>
                  <RowCell value={g.delayTime.v} onChange={(v) => update((d) => { d.gates[i].delayTime = { v }; })} />
                  <RowCell value={g.actionTime.v} onChange={(v) => update((d) => { d.gates[i].actionTime = { v }; })} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      <HotRunnerSection sheet={sheet} update={update} forceOpen={forceOpen} expandSignal={expandSignal} captureMode={captureMode} />
    </div>
  );
}

function HotRunnerSection({ sheet, update, forceOpen, expandSignal = 0, captureMode = false }: HotRunnerProps) {
  const usedCount = sheet.hotRunner.filter((zone) => zone.used.v === '사용').length;
  const zoneCount = sheet.hotRunner.length;
  const zonesPerColumn = 12;
  const columns = Array.from({ length: Math.ceil(zoneCount / zonesPerColumn) }, (_, index) => index * zonesPerColumn);

  return (
    <CollapsibleSection
      forceOpen={forceOpen} expandSignal={expandSignal}
      title={`핫러너 (${zoneCount}존 · 사용 ${usedCount}존)`}
      icon={<Flame size={18} className={ICON_CLASS} />}
    >
      <div className="grid grid-cols-2 gap-3">
        {columns.map((start) => (
          <div key={start} className="min-w-0 overflow-x-auto">
            <table aria-label={`핫러너 ${start + 1}~${Math.min(start + zonesPerColumn, zoneCount)}존`} className="cad-table w-full border-collapse">
              <TableHead>
                <Th>존</Th><Th>사용</Th><Th>설정온도</Th>
              </TableHead>
              <tbody>
                {sheet.hotRunner.slice(start, start + zonesPerColumn).map((zone, offset) => {
                  const index = start + offset;
                  return (
                    <tr key={zone.no} className="odd:bg-[#f4f7fb]">
                      <td className="border-b border-[#e6ecf3] px-1.5 py-1 text-[12px] font-bold text-[#1D4ED8]">{Number(zone.no)}</td>
                      <td className="border-b border-[#e6ecf3] p-0">
                        {captureMode ? (
                          <div className={TABLE_SELECT_CAPTURE_CLASS}>{zone.used.v || '—'}</div>
                        ) : (
                          <select
                            aria-label={`핫러너 ${Number(zone.no)}존 사용`}
                            value={HOT_RUNNER_USED_OPTIONS.includes(zone.used.v) ? zone.used.v : ''}
                            onChange={(event) => {
                              const v = event.currentTarget.value;
                              update((d) => { d.hotRunner[index].used = { v }; });
                            }}
                            className={TABLE_SELECT_CLASS}
                          >
                            <option value="" aria-label="선택 해제">—</option>
                            {HOT_RUNNER_USED_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
                          </select>
                        )}
                      </td>
                      <RowCell value={zone.setTemp.v} onChange={(v) => update((d) => { d.hotRunner[index].setTemp = { v }; })} />
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </CollapsibleSection>
  );
}
