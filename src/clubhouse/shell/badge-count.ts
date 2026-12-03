import type { ChShellData } from '../data/shell';
import type { ChNavItem } from './nav';

// A leaf module: section-switch.tsx needs this and must not import Sidebar.tsx
// (Sidebar > Dock > phone-chrome > section-switch would close a runtime cycle).
// CH-1212: `badges` are NotificationBadgeProvider's counts, which hold a count whose read failed at the value it last
// showed; this draws them as given, so a failed read never takes a badge away.
export function badgeCount(
  item: ChNavItem,
  badges: { messages: number; announcements: number; tasks: number; travel: number },
  shell: ChShellData,
): number | null {
  if (item.badge === 'messages')
    return badges.messages > 0 ? badges.messages : null;
  if (item.badge === 'hub') {
    // A player: the same sum as the current app's Team Hub badge (src/lib/golf/nav-registry.ts). A coach's polled counts
    // are zero here, so the sum is the shell's overdue tasks alone (read with the page, not polled).
    const n = badges.announcements + badges.tasks + badges.travel + (shell.overdueTasks ?? 0);
    return n > 0 ? n : null;
  }
  if (item.badge === 'joinRequests')
    return shell.pendingJoinRequests ? shell.pendingJoinRequests : null;
  return null;
}
