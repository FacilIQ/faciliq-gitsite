import { useEffect, useMemo, useState } from "preact/hooks";
import {
  DATA_ENDPOINT,
  DEFAULT_SEARCH_TYPES,
  DEFAULT_GROUP_LIMIT,
  MIN_QUERY_LENGTH,
  PROJECT_SOURCE_NAMES,
  ProjectSourceName,
  SEARCH_DEBOUNCE_MS,
  SearchEntityType,
  SearchErrorResponse,
  SearchResponse,
  SearchResultGroup,
  SearchSuccessResponse,
} from "../../shared/contract";
import { mergeProjectGroups } from "../../shared/mergeProjectGroups";

/** Fetch every searchable type once per query; chip toggles filter client-side. */
const ALL_SEARCH_TYPES = DEFAULT_SEARCH_TYPES;

const searchCache = new Map<string, SearchResultGroup[]>();

interface UseSearchOptions {
  endpoint: string;
  query: string;
  types: SearchEntityType[];
}

interface UseSearchResult {
  groups: SearchResultGroup[];
  loading: boolean;
  /** Input changed but the list still shows the prior query's rows. */
  refreshing: boolean;
  error: string | null;
  hasQuery: boolean;
}

function formatError(body: SearchErrorResponse | null, status: number): string {
  if (body?.message) return body.message;
  return "Search request failed (HTTP " + status + ").";
}

function cacheKey(query: string): string {
  return query.toLowerCase();
}

export function useSearch({ endpoint, query, types }: UseSearchOptions): UseSearchResult {
  const [allGroups, setAllGroups] = useState<SearchResultGroup[]>([]);
  /** The query string that `allGroups` currently reflects. */
  const [settledQuery, setSettledQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = query.trim();
  const hasQuery = trimmed.length >= MIN_QUERY_LENGTH;

  const groups = useMemo(
    () => allGroups.filter((group) => types.includes(group.type)),
    [allGroups, types],
  );

  const refreshing =
    hasQuery && trimmed !== settledQuery && allGroups.length > 0;

  useEffect(() => {
    if (!hasQuery) {
      setAllGroups([]);
      setSettledQuery("");
      setLoading(false);
      setError(null);
      return;
    }

    const key = cacheKey(trimmed);
    const hadVisibleResults = allGroups.length > 0;

    const settle = (nextGroups: SearchResultGroup[]) => {
      setAllGroups(nextGroups);
      setSettledQuery(trimmed);
      setLoading(false);
      setError(null);
    };

    const cached = searchCache.get(key);
    if (cached) {
      settle(cached);
      return;
    }

    setLoading(true);
    setError(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      // One request per type, all at once. A big org takes about 1s for properties, 2s for
      // projects and 4s for contractors, so the fast groups paint while the slow one runs.
      const arrived = new Map<SearchEntityType, SearchResultGroup>();
      let pendingCount = ALL_SEARCH_TYPES.length - 1 + PROJECT_SOURCE_NAMES.length;
      let firstError: string | null = null;

      const publish = () => {
        const ordered = ALL_SEARCH_TYPES.map((type) => arrived.get(type)).filter(
          (group): group is SearchResultGroup => !!group,
        );
        setAllGroups(ordered);
        setSettledQuery(trimmed);
      };

      const finish = () => {
        pendingCount -= 1;
        if (pendingCount > 0 || controller.signal.aborted) return;
        setLoading(false);
        if (firstError) {
          setError(firstError);
          if (!arrived.size && !hadVisibleResults) setAllGroups([]);
          setSettledQuery(trimmed);
        } else {
          searchCache.set(
            key,
            ALL_SEARCH_TYPES.map((type) => arrived.get(type)).filter((g): g is SearchResultGroup => !!g),
          );
          setError(null);
        }
      };

      // Projects come from two lists, Capex and R&M. Each is a few fixed-cost queries, so they
      // run as two requests at once and the group shows when both are back.
      const projectParts = new Map<string, SearchResultGroup>();

      const request = async (type: SearchEntityType, projectSource?: string) => {
        try {
          const response = await fetch(endpoint || DATA_ENDPOINT, {
            method: "POST",
            credentials: "same-origin",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({
              action: "search",
              q: trimmed,
              types: [type],
              ...(projectSource ? { projectSource } : {}),
            }),
            signal: controller.signal,
          });
          const body = (await response.json()) as SearchResponse;
          if (controller.signal.aborted) return;
          if (!response.ok || body.status === "error") {
            firstError = firstError || formatError(body.status === "error" ? body : null, response.status);
          } else {
            const group = (body as SearchSuccessResponse).data.groups.find((g) => g.type === type);
            if (group && projectSource) {
              // GitSite port: remember each project's list, for its SPA route.
              group.results.forEach((item) => { item.projectSource = projectSource as ProjectSourceName; });
              projectParts.set(projectSource, group);
              if (projectParts.size === PROJECT_SOURCE_NAMES.length) {
                arrived.set(
                  type,
                  mergeProjectGroups(
                    PROJECT_SOURCE_NAMES.map((name) => projectParts.get(name) as SearchResultGroup),
                    DEFAULT_GROUP_LIMIT,
                  ),
                );
                publish();
              }
            } else if (group) {
              arrived.set(type, group);
              publish();
            }
          }
        } catch (err) {
          if (controller.signal.aborted) return;
          firstError = firstError || (err instanceof Error ? err.message : "Search failed.");
        } finally {
          finish();
        }
      };

      ALL_SEARCH_TYPES.forEach((type) => {
        if (type === "project") PROJECT_SOURCE_NAMES.forEach((name) => void request(type, name));
        else void request(type);
      });
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [endpoint, hasQuery, trimmed]);

  return { groups, loading, refreshing, error, hasQuery };
}
