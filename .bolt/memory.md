# Project memory

## Product intent & audience

- Korean-language mobile PWA for injection molding engineers/operators: photograph (or upload) injection molding machine monitors and hot runner controller screens, auto-organize into a structured injection conditions table (사출조건표).
- Core flows: photo input with per-photo tagging → collapsible/editable conditions table → CSV export, localStorage history, mailto share, navigator.share.
- Must work fully without an API key: sample dataset (M224-034, ABS resin) powers immediate testing; Vision AI (Gemini/OpenAI) key entry is prepared in a settings modal for future photo-analysis integration.

## Brand personality & voice

- Industrial-practical tool: precise, trustworthy, efficiency-focused.
- Korean UI copy; app name "사출조건 스냅".

## Visual design & UX direction

- White/blue palette, clean mobile-first UI; standalone PWA (manifest, icons as webp, theme color).
- Camera capture via `accept="image/*" capture="environment"`; multi-upload with thumbnails, category tags (사출/계량/히터/사출게이트/핫러너), delete.
- Results view: collapsible sections, every numeric cell tap-to-edit inline.
- Hot runner (24 zones): active zones (001–007) shown first; unused (TC.Op) zones behind an expand toggle.
- Clock icon opens history panel; gear icon opens AI settings modal.

## Decisions, constraints & rationale

- Stack: Vite + React + TypeScript + Tailwind; lucide-react icons; `@/` path alias to `src/`.
- CSV export includes UTF-8 BOM, filename `금형명_사출조건표.csv` (Korean-safe in Excel).
- History keyed by mold name in localStorage; AI keys stored browser-local only.
- Share falls back to clipboard copy when `navigator.share` unsupported.
- Build and type checks pass.

## Open questions & assumptions

- Actual Vision AI analysis (Gemini/OpenAI) is not yet wired — sample data + manual editing is the current flow; user may request integration next.
- OCR accuracy/field mapping from real monitor photos unverified.
- Assumed data model covers: injection 1–5 passes, holding 1–3, metering 1–4, forced pullback 1–2, heaters, 16 gates, 24 hot runner zones.