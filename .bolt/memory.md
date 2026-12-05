# Project memory

## Product intent & audience

- Korean-language mobile PWA for injection molding engineers/operators: photograph injection molding machine monitors and hot runner controller screens, auto-organize into a structured injection conditions table (사출조건표).
- Core flows: photo input with per-photo tagging → collapsible/editable conditions table → CSV export, localStorage history, mailto share, navigator.share.
- Works without an API key: sample dataset (M224-034, ABS resin); Vision AI (Gemini/OpenAI) key entry in settings modal enables photo analysis.
- Third tab **[시사출 보고서]**: trial report generation for documenting molding trial defects.
- **Name plate recognition**: [사진 촬영] button at the bottom of both 사출조건표 and 시사출 보고서 captures a mold name plate; Vision AI extracts 모델명, 품명, Code-No. and auto-fills fields. Recognized values are shared between the two tabs (single shared name-plate info state). Part of the 사출조건표 feature scope; report tab consumes the shared result. Without an API key, a settings prompt is shown; existing manual values are preserved. Legacy history entries without name-plate data remain compatible.

## Brand personality & voice

- Industrial-practical tool: precise, trustworthy, efficiency-focused.
- Korean UI copy; app name "사출조건 스냅".

## Visual design & UX direction

- White/blue palette, clean mobile-first UI; standalone PWA (manifest, webp icons, theme color).
- Camera capture via `accept="image/*" capture="environment"`; multi-upload with thumbnails and delete.
- Conditions table: collapsible sections, tap-to-edit numeric cells; hot runner 24 zones with active zones (001–007) first, TC.Op zones behind expand toggle.
- Severity badges color-coded: 긴급=red / 보통=orange / 경미=green.
- Clock icon → history panel; gear icon → AI settings modal.
- Report tab: header (금형명·수지 auto-linked from conditions table; 모델명·품명·Code-No. from name-plate recognition, 작성일, 작성자), key conditions summary box, numbered defect list sorted by severity; print stylesheet for clean A4 portrait output via `window.print()`.
- Trial number selector: five equal-width buttons (T1–T5) in a single-row 5-column grid on its own full-width row below 작성일; selected degree dark blue, shown in report badge, preview, mail subject/body, share/copy text.

## Decisions, constraints & rationale

- Stack: Vite + React + TypeScript + Tailwind; lucide-react icons; `@/` path alias (per `.bolt/prompt` global instructions).
- Trial degree extended T1–T3 → **T1–T5**; selector on full-width row for mobile fit. Legacy T1–T3 reports remain loadable.
- Name plate recognition implemented as shared type + Vision AI capture component; internal hot-runner section typing relaxed to receive only needed data (type-check fix). Mail summary includes name-plate info.
- Report tab follows existing patterns: same camera/upload mechanics, 10 defect-type tags (multi-select, 기타 → custom input), free-text fields.
- Key conditions (사출시간, 보압전환, 냉각시간, 실린더/노즐/핫러너 온도) pulled live from conditions table state.
- Exports: mailto (auto-composed subject/body), navigator.share with clipboard fallback, text summary copy, print/PDF.
- History saved to localStorage keyed by mold name + trial degree; restored with full content (photos, comments, name-plate data).
- CSV export includes UTF-8 BOM, filename `금형명_사출조건표.csv`; AI keys stored browser-local only.
- Build and type checks pass.

## Open questions & assumptions

- Name plate OCR accuracy on real engraved/cast plates unverified; fallback format variations (vendors, layouts) not yet handled.
- Vision AI analysis (conditions-table extraction, defect tags/comments drafts) prepared but dependent on real API results; sample data + manual editing is the current fallback flow.
- Data model assumes: injection 1–5 passes, holding 1–3, metering 1–4, forced pullback 1–2, heaters, 16 gates, 24 hot runner zones.
- Print/PDF layout verified only via browser print preview; real A4 output on target devices untested.
- Whether T4/T5 reports need distinct fields/templates vs. T1–T3 (currently identical) is unconfirmed.