/**
 * The attribute a many-line field opts in with to get the iOS app's keyboard accessory bar, and its Done key (KB-5,
 * owner pick 3 Dec 2026). Clubhouse's notes boxes (`Textarea` whose Return adds a line) set it; nothing else does, so
 * BaseballHelm's textareas, and any field without it, keep the bar-less keyboard as before. Read by
 * `wantsKeyboardAccessoryBar` in capacitor.ts. Its own module so a field can set it without loading the Capacitor
 * plugins.
 */
export const KEYBOARD_DONE_BAR_ATTR = 'data-keyboard-done-bar';
