/** @jsxImportSource preact */
export function PanelError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div class="sl-panel-error" role="alert">
      {message}
    </div>
  );
}

function errorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  if (
    raw.includes("RemoteSecurityException") ||
    /do not have (Edit|View) privileges/i.test(raw) ||
    raw.includes("myassn.") ||
    raw.includes("ops.authorize")
  ) {
    return "That action failed because you don't have permission. Contact your administrator.";
  }
  if (raw.length > 180) return fallback;
  return raw;
}

export { errorMessage };
