/** @jsxImportSource preact */
import { SearchResultItem } from "../../shared/contract";

interface ResultListItemProps {
  item: SearchResultItem;
  active?: boolean;
  onSelect: (item: SearchResultItem) => void;
  onHighlight?: () => void;
}

export function ResultListItem({ item, active, onSelect, onHighlight }: ResultListItemProps) {
  const showThumb = item.type === "property" || item.type === "contractor";

  return (
    <button
      type="button"
      class={`fios-list-item ${active ? "fios-list-item-active" : ""}`}
      onMouseEnter={() => onHighlight?.()}
      onClick={() => onSelect(item)}
    >
      {showThumb ? (
        item.imageUrl ? (
          <span class="fios-list-thumb">
            <img src={item.imageUrl} alt="" loading="lazy" />
          </span>
        ) : (
          <span class="fios-list-thumb fios-list-thumb-empty" aria-hidden="true" />
        )
      ) : null}
      <span class="fios-list-body">
        <span class="fios-list-main">
          <span class="fios-list-title">{item.title}</span>
          {item.badge ? <span class="fios-badge">{item.badge}</span> : null}
        </span>
        <span class="fios-list-sub">{item.subtitle}</span>
      </span>
    </button>
  );
}
