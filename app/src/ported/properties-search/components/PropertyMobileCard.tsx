/** @jsxImportSource preact */
import {
  ChevronRight,
  MapPin,
  Phone,
} from "lucide-preact";
import { PropertyPhoto } from "./PropertyPhoto";
import type { PropertyTableRow } from "../types";

interface PropertyMobileCardProps {
  row: PropertyTableRow;
  onPhotoPreview?: (fullUrl: string) => void;
}

function formatCityLine(city: string | null | undefined, state: string | null | undefined): string | null {
  const cityText = city?.trim();
  const stateText = state?.trim();
  if (cityText && stateText) return `${cityText}, ${stateText}`;
  return cityText ?? stateText ?? null;
}

export function PropertyMobileCard({ row, onPhotoPreview }: PropertyMobileCardProps) {
  const cityLine = formatCityLine(row.city, row.state);
  const address = row.address?.trim() || null;
  const contact = row.propertyContact?.trim() || null;
  const propertyNumber = row.propertyNumber?.trim() || null;

  return (
    <article class="property-mobile-card">
      <div class="property-mobile-card__photo">
        <PropertyPhoto
          thumbnailUrl={row.photoThumbnailUrl}
          fullUrl={row.photoFullUrl}
          alt={row.name ?? "Property photo"}
          onPreview={onPhotoPreview}
        />
      </div>

      <div class="property-mobile-card__body">
        <h3 class="property-mobile-card__name">{row.name?.trim() || "Unnamed property"}</h3>

        {propertyNumber ? (
          <span class="property-mobile-card__badge">{propertyNumber}</span>
        ) : null}

        {address || cityLine ? (
          <p class="property-mobile-card__meta property-mobile-card__meta--address">
            <MapPin class="property-mobile-card__icon" size={14} strokeWidth={2} aria-hidden={true} />
            <span>
              {address ? <span class="property-mobile-card__line">{address}</span> : null}
              {cityLine ? <span class="property-mobile-card__line">{cityLine}</span> : null}
            </span>
          </p>
        ) : null}

        {contact ? (
          <p class="property-mobile-card__meta property-mobile-card__meta--contact">
            <Phone class="property-mobile-card__icon" size={14} strokeWidth={2} aria-hidden={true} />
            <span>{contact}</span>
          </p>
        ) : null}
      </div>

      <ChevronRight class="property-mobile-card__chevron" size={20} strokeWidth={2} aria-hidden={true} />
    </article>
  );
}
