const base = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const PlayIcon = () => <svg {...base}><path d="M5 3.2v9.6L12.6 8z" fill="currentColor" stroke="none" /></svg>;
export const PauseIcon = () => <svg {...base}><path d="M5 3.5v9M11 3.5v9" strokeWidth="2.2" /></svg>;
export const StepIcon = () => <svg {...base}><path d="M4 3.2v9.6L10.4 8z" fill="currentColor" stroke="none" /><path d="M12 3.5v9" strokeWidth="1.8" /></svg>;
export const ResetIcon = () => <svg {...base}><path d="M3 8a5 5 0 1 0 1.6-3.7" /><path d="M2.6 2.4v2.8h2.8" /></svg>;
export const LeftPanelIcon = () => <svg {...base}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M6 3v10" /></svg>;
export const RightPanelIcon = () => <svg {...base}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M10 3v10" /></svg>;
export const BottomPanelIcon = () => <svg {...base}><rect x="2" y="3" width="12" height="10" rx="1.5" /><path d="M2 9.5h12" /></svg>;
export const FocusIcon = () => <svg {...base}><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>;
export const TargetIcon = () => <svg {...base}><circle cx="8" cy="8" r="4.5" /><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3" /></svg>;
export const PlusIcon = () => <svg {...base}><path d="M8 3.5v9M3.5 8h9" /></svg>;
export const TrashIcon = () => <svg {...base}><path d="M3 4.5h10M6.2 4.5V3h3.6v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5" /></svg>;
export const CloseIcon = () => <svg {...base}><path d="M4 4l8 8M12 4l-8 8" /></svg>;
export const LogoMark = () => (
  <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <ellipse cx="16" cy="16" rx="13" ry="5.6" stroke="#e8b45a" strokeWidth="1.5" transform="rotate(-28 16 16)" />
    <circle cx="16" cy="16" r="3.4" fill="#e9e6df" />
    <circle cx="26.6" cy="9.8" r="1.9" fill="#e8b45a" />
  </svg>
);
