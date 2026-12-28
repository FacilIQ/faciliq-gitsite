import { useEffect, useRef, useState } from "preact/hooks";
import { fetchFilterCatalog } from "./fetchPayload";
import { type FilterCatalog } from "./filterCatalog";
import { collectFilterOptions } from "./projectFilters";
import type { ProjectTableRow } from "../types";

function catalogFromRows(rows: ProjectTableRow[]): FilterCatalog {
  const collected = collectFilterOptions(rows);
  return {
    properties: collected.properties,
    ownershipEntities: collected.ownershipEntities,
    propertyTypes: collected.propertyTypes,
    previousOwnerships: collected.previousOwnerships,
    subStatuses: collected.subStatuses,
    units: collected.units,
    assets: collected.assets,
    supervisors: collected.supervisors,
    people: collected.people,
    propertyPages: [],
  };
}

/**
 * One request for the whole catalog. Lists stay empty until it finishes, then they
 * appear together. `fallbackRows` is only for a page that already has every project
 * in memory (the local mock); the live page does not fill these from the project dump.
 */
export function useFilterCatalog(fallbackRows: ProjectTableRow[] | null) {
  const fallbackRef = useRef(fallbackRows);
  fallbackRef.current = fallbackRows;
  const [catalog, setCatalog] = useState<FilterCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchFilterCatalog(controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setCatalog(value);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        const rows = fallbackRef.current;
        if (rows && rows.length > 0) {
          setCatalog(catalogFromRows(rows));
          setError(null);
          return;
        }
        setError(caught instanceof Error ? caught.message : String(caught));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return { catalog, loading, error };
}
