/** @jsxImportSource preact */
import { createPortal } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Download } from "lucide-preact";

interface ExportMenuProps {
  disabled: boolean;
  title: string;
  onExport: (includeLink: boolean) => void;
  /** Name of the optional first column of record links, such as "Project link". */
  linkLabel?: string;
}

interface PanelStyle {
  top?: string;
  bottom?: string;
  right: string;
}

export function ExportMenu({ disabled, title, onExport, linkLabel = "Record link" }: ExportMenuProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [includeLink, setIncludeLink] = useState(false);
  const [panelStyle, setPanelStyle] = useState<PanelStyle | null>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      setPanelStyle(null);
      return;
    }

    function updatePosition() {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const gap = 6;
      const padding = 12;
      const spaceBelow = window.innerHeight - rect.bottom - gap - padding;
      const openAbove = spaceBelow < 180;
      setPanelStyle(
        openAbove
          ? {
              bottom: `${window.innerHeight - rect.top + gap}px`,
              right: `${window.innerWidth - rect.right}px`,
            }
          : {
              top: `${rect.bottom + gap}px`,
              right: `${window.innerWidth - rect.right}px`,
            },
      );
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function isInsideMenu(target: Node | null): boolean {
      if (!target) return false;
      return triggerRef.current?.contains(target) === true || panelRef.current?.contains(target) === true;
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!isInsideMenu(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const panel =
    open && panelStyle ? (
      <div
        ref={panelRef}
        class="ap-export-menu__panel"
        role="dialog"
        aria-label="Export"
        style={{
          position: "fixed",
          top: panelStyle.top,
          bottom: panelStyle.bottom,
          right: panelStyle.right,
        }}
      >
        <label class="ap-export-menu__option">
          <input
            type="checkbox"
            checked={includeLink}
            onChange={(event) => setIncludeLink((event.currentTarget as HTMLInputElement).checked)}
          />
          <span>
            <span class="ap-export-menu__label">{linkLabel}</span>
            <span class="ap-export-menu__hint">Add {linkLabel.toLowerCase()}s as the first CSV column.</span>
          </span>
        </label>
        <button
          type="button"
          class="ap-export-menu__download"
          onClick={() => {
            onExport(includeLink);
            setOpen(false);
          }}
        >
          <Download size={16} strokeWidth={2} aria-hidden={true} />
          Download CSV
        </button>
      </div>
    ) : null;

  return (
    <div class="ap-export-menu">
      <button
        ref={triggerRef}
        type="button"
        class="ap-toolbar-btn"
        disabled={disabled}
        title={title}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((current) => !current)}
      >
        <Download size={16} strokeWidth={2} aria-hidden={true} />
        Export
      </button>
      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
