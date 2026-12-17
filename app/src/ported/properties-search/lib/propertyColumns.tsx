/** @jsxImportSource preact */
import type { TableColumn } from "../../table-preact";
import { PropertyPhoto } from "../components/PropertyPhoto";
import type { PropertyTableRow } from "../types";
import { usableDisplayText } from "./displayText";
import { isPlainClick, spaHref, spaNavigate, spaPropertyPath } from "./spaLinks";

function displayValue(value: string | null | undefined) {
  if (!usableDisplayText(value)) {
    return <span class="ap-table-cell-empty">—</span>;
  }
  return value.trim();
}

/**
 * GitSite port: the property name is a real link to /spa/properties/<id> so middle-click and
 * "open in new tab" work. A plain click goes through the router; the row click does the same.
 */
function propertyNameCell(row: PropertyTableRow) {
  const path = spaPropertyPath(row);
  const name = row.name;
  if (!path || !usableDisplayText(name)) return displayValue(name);
  return (
    <a
      class="ap-property-link"
      href={spaHref(path)}
      onClick={(event) => {
        event.stopPropagation();
        if (!isPlainClick(event)) return;
        event.preventDefault();
        spaNavigate(path);
      }}
    >
      {name.trim()}
    </a>
  );
}

function formatCityStateZip(
  city: string | null | undefined,
  state: string | null | undefined,
  postalCode: string | null | undefined,
): string | null {
  const cityText = city?.trim();
  const stateText = state?.trim();
  const zipText = postalCode?.trim();

  let location = "";
  if (cityText && stateText) location = `${cityText}, ${stateText}`;
  else location = cityText ?? stateText ?? "";

  if (location && zipText) return `${location} ${zipText}`;
  if (location) return location;
  return zipText ?? null;
}

/**
 * Minimum column widths in px — FacilIQ sets `html { font-size: 10px }`, so rem-based
 * widths render ~40% smaller than intended. Use px for stable layout locally and in prod.
 */
export const PROPERTY_COLUMN_WIDTHS = {
  photoThumbnailUrl: "112px",
  name: "260px",
  propertyNumber: "120px",
  propertyType: "200px",
  address: "200px",
  city: "200px",
  propertyContact: "200px",
  ownershipEntity: "200px",
  acquisitionDate: "200px",
} as const satisfies Partial<Record<keyof PropertyTableRow & string, string>>;

function fixedColumn(
  key: keyof typeof PROPERTY_COLUMN_WIDTHS,
  column: Omit<TableColumn<PropertyTableRow>, "key" | "width" | "minWidth">,
): TableColumn<PropertyTableRow> {
  const width = PROPERTY_COLUMN_WIDTHS[key];
  return { key, width, minWidth: width, ...column };
}

/** Columns aligned with the production allPropertiesImageView report (after client column split). */
export function buildPropertyColumns(
  onPhotoPreview?: (fullUrl: string) => void,
): TableColumn<PropertyTableRow>[] {
  return [
    fixedColumn("photoThumbnailUrl", {
      label: "Photo",
      sortable: false,
      render: (row) => (
        <PropertyPhoto
          thumbnailUrl={row.photoThumbnailUrl}
          fullUrl={row.photoFullUrl}
          alt={row.name ?? "Property photo"}
          onPreview={onPhotoPreview}
        />
      ),
    }),
    fixedColumn("name", {
      label: "Property",
      render: propertyNameCell,
    }),
    fixedColumn("propertyNumber", {
      label: "Property #",
      render: (row) => displayValue(row.propertyNumber),
    }),
    fixedColumn("propertyType", {
      label: "Property type",
      render: (row) => displayValue(row.propertyType),
    }),
    fixedColumn("address", {
      label: "Address",
      render: (row) => displayValue(row.address),
    }),
    fixedColumn("city", {
      label: "City/State",
      render: (row) => displayValue(formatCityStateZip(row.city, row.state, row.postalCode)),
    }),
    fixedColumn("propertyContact", {
      label: "Property Contact",
      render: (row) => displayValue(row.propertyContact),
    }),
    fixedColumn("ownershipEntity", {
      label: "Ownership",
      render: (row) => displayValue(row.ownershipEntity),
    }),
    fixedColumn("acquisitionDate", {
      label: "Acquisition date",
      render: (row) => displayValue(row.acquisitionDate),
    }),
  ];
}
