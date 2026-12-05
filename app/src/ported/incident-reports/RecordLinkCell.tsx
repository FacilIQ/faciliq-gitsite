/** @jsxImportSource preact */
import { CellText } from "../table-preact/report";
import { isPlainClick, type RecordLink } from "./lib/spaLinks";

/**
 * The ticket / claim number cell (the kit's TicketLink look). SPA links go through the router on a
 * plain click; classic links open in a new tab. The click never reaches the row's own handler.
 */
export function RecordLinkCell({
  text,
  link,
  navigate,
}: {
  text: string;
  link: RecordLink | null;
  navigate: (path: string) => void;
}) {
  const label = text.trim();
  if (!link || !label) return <CellText value={text} className="font-medium" />;
  return (
    <a
      class="font-medium ap-ticket-link ap-cell-ellipsis"
      href={link.href}
      title={label}
      {...(link.spa ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      onClick={(event) => {
        event.stopPropagation();
        if (!link.spa || !isPlainClick(event)) return;
        event.preventDefault();
        navigate(link.path);
      }}
    >
      {label}
    </a>
  );
}
