/** @jsxImportSource preact */
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useNavigate } from "react-router-dom";
import { ApiError, maestroGet } from "../../api";
import { BASENAME } from "../../lib/base";
import { CACHE_KEYS, KIND_COLORS, loadNav, mountApprovalPage, pendingDots, type ApprovalPageData, type NavInfo } from "./lib/approvalCards";
import { mountContractorApprovalPage, type ContractorPageData } from "./lib/contractorApprovalCards";
import { isPlainClick, type ResolvedLink } from "./lib/spaLinks";
import { APPROVAL_TYPES, CAPEX_PILLS, isNotice, typeInfo, type ApprovalPayload } from "./lib/types";
import "./styles.css";

/*
 * GitSite mount for the Pending Approvals pages (ported from faciliq-relate-apps
 * apps/merge-reports/vanilla/approvals-* and shared/approvalCards.ts). Styles are scoped under
 * #ap-root[data-app="approvals"].
 *
 * Reads: GET /b/faciliqMaestro?action=approval&type=<type> (the page payload) and
 * GET /b/faciliqMaestro?action=approval (which tabs this user gets, same rule as the classic pills).
 * Writes: none from this file. The vendored card renderer posts decisions exactly as the classic
 * page did (the payload's own `decide` / `saveNote` / `saveDraft` / `reassign` targets, and
 * /b/contractorNotes action=decide for contractors), only when the user signs in a dialog.
 */

type LoadState =
  | { kind: "loading" }
  | { kind: "error"; message: string; forbidden: boolean }
  | { kind: "ready"; data: ApprovalPayload };

/** undefined = still loading; null = the nav call failed (every tab shows). */
type NavState = NavInfo | null | undefined;

function tabVisible(nav: NavState, kind: string): boolean {
  if (!nav) return true;
  if (nav.isAdmin) return true;
  return !!(nav.pages as Record<string, { visible: boolean } | undefined>)[kind]?.visible;
}

export function ApprovalsRoute({ type }: { type: string }) {
  const navigate = useNavigate();
  const info = typeInfo(type);
  const [nav, setNav] = useState<NavState>(undefined);
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const dots = useMemo(() => pendingDots(), [nav]);

  useEffect(() => {
    let live = true;
    loadNav().then((n) => {
      if (live) setNav(n);
    });
    return () => {
      live = false;
    };
  }, []);

  // /approvals with no type: the first type this user can approve that has one waiting, else the
  // first type they can approve (as the classic CapEx page chose its tab).
  useEffect(() => {
    if (type || nav === undefined) return;
    const allowed = APPROVAL_TYPES.filter((t) => tabVisible(nav, t.kind));
    const target = allowed.find((t) => dots[CACHE_KEYS[t.kind]]) ?? allowed[0] ?? APPROVAL_TYPES[0];
    navigate(`/approvals/${target.type}`, { replace: true });
  }, [type, nav, dots, navigate]);

  useEffect(() => {
    if (!info) return;
    let live = true;
    setState({ kind: "loading" });
    maestroGet<ApprovalPayload>("approval", { type: info.type })
      .then((data) => {
        if (live) setState({ kind: "ready", data });
      })
      .catch((error: unknown) => {
        if (!live) return;
        // FORBIDDEN (JSON 403) is "this account cannot see approvals" (contractors). A non-JSON 403
        // is a lost session, which the login gate handles.
        const forbidden =
          error instanceof ApiError && !error.needsLogin && (error.code === "FORBIDDEN" || error.status === 403);
        const message = forbidden ? "Not available for your account" : error instanceof Error ? error.message : String(error);
        setState({ kind: "error", message, forbidden });
      });
    return () => {
      live = false;
    };
  }, [info, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  const openHref = useCallback(
    (link: ResolvedLink, newTab: boolean) => {
      if (link.spa && !newTab) navigate(link.path);
      else window.open(link.href, "_blank", "noopener");
    },
    [navigate],
  );

  // Mount the vanilla renderer into the page; dispose on type change, refetch or unmount.
  useEffect(() => {
    const el = mountRef.current;
    const host = rootRef.current;
    if (!el || !host || !info || state.kind !== "ready" || isNotice(state.data)) return;
    const data = state.data;
    let dispose: () => void;
    if (info.type === "contractors") {
      dispose = mountContractorApprovalPage(el, data as ContractorPageData, { host, openHref });
    } else {
      const page = data as ApprovalPageData;
      const prepared: ApprovalPageData = {
        ...page,
        kind: page.kind || info.kind,
        title: page.title ?? "",
        intro: page.intro ?? "",
        cards: Array.isArray(page.cards) ? page.cards.slice() : [],
      };
      dispose = mountApprovalPage(el, prepared, { host, openHref, reload, cacheKey: CACHE_KEYS[info.kind] });
    }
    return () => dispose();
  }, [state, info, openHref, reload]);

  // Tabs wait for the nav answer (cached for 10 minutes), so a user does not see tabs flash away.
  // Classic: only the CapEx page has pills (its six types), drawn under the title.
  const capexPage = CAPEX_PILLS.some((p) => p.type === type);
  const tabs =
    nav === undefined || !capexPage
      ? []
      : CAPEX_PILLS.map((p) => ({ ...p, kind: typeInfo(p.type)!.kind })).filter((t) => t.type === type || tabVisible(nav, t.kind));

  return (
    <div id="ap-root" data-app="approvals" ref={rootRef}>
      <div class={`apr-wrap${tabs.length ? " apr-wrap--pills" : ""}`}>
        <nav class="apr-tabs" hidden={!tabs.length} aria-label="Approval types">
          {tabs.map((t) => {
            const on = t.type === type;
            const work = !on && !!dots[CACHE_KEYS[t.kind]];
            const path = `/approvals/${t.type}`;
            return (
              <a
                key={t.type}
                class={`apr-tab${on ? " is-on" : ""}${work ? " has-work" : ""}`}
                style={{ "--kind": KIND_COLORS[t.kind] } as Record<string, string>}
                href={BASENAME + path}
                aria-current={on ? "page" : undefined}
                title={work ? "You have one waiting" : undefined}
                onClick={(event: MouseEvent) => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  if (!on) navigate(path);
                }}
              >
                {t.label}
              </a>
            );
          })}
        </nav>

        {!type ? (
          <p class="apr-state" role="status">
            Loading approvals…
          </p>
        ) : !info ? (
          <div class="apr-notice" role="alert">
            Unknown approval type “{type}”. Pick a type above.
          </div>
        ) : state.kind === "loading" ? (
          <p class="apr-state" role="status">
            Loading {info.label} approvals…
          </p>
        ) : state.kind === "error" ? (
          <div class={`apr-notice${state.forbidden ? "" : " apr-notice--error"}`} role="alert">
            {state.forbidden ? (
              <strong>{state.message}</strong>
            ) : (
              <>
                {info.label} approvals did not load: {state.message}
                <button type="button" class="apr-retry" onClick={reload}>
                  Try again
                </button>
              </>
            )}
          </div>
        ) : isNotice(state.data) ? (
          <div class="apr-notice">{state.data.notice}</div>
        ) : null}

        <div ref={mountRef} />
      </div>
    </div>
  );
}
