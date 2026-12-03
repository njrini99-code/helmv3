/** The event the shell's suggestion host listens for (SendSuggestionHost, shell/SendSuggestion.tsx). */
export const CH_SUGGEST_EVENT = 'ch:send-suggestion';

/**
 * Opens the one Send a suggestion sheet (CH-1913), from the desk's account menu, the phone's account sheet or the
 * command palette, as `openReportProblem` does for Report a problem. Nothing listens outside the signed-in Clubhouse frame.
 */
export function openSendSuggestion(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(CH_SUGGEST_EVENT));
}
