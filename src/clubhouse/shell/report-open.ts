/** The event the shell's report host listens for (ReportProblemHost, shell/ReportProblem.tsx). */
export const CH_REPORT_EVENT = 'ch:report-problem';

/**
 * Opens the one Report a problem sheet (CH-1912), from the desk's account menu, the phone's account sheet or the command
 * palette, as `openCommandPalette` does for the palette. Nothing listens outside the signed-in Clubhouse frame.
 */
export function openReportProblem(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CH_REPORT_EVENT));
}
