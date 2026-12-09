// An old address: its layout sends each role to its Clubhouse screen (src/clubhouse/routes/alias.ts), and the Clubhouse
// frame shows a role it does not send on its coach-only state. Nothing renders here.
// @next-codemod-ignore Cache Components adoption: this segment temporarily allows blocking.
// Remove this opt-out after verifying the segment passes validation without it.
// See: https://nextjs.org/docs/app/guides/migrating-to-cache-components
export const instant = false;

export default function AliasPage() {
  return null;
}
