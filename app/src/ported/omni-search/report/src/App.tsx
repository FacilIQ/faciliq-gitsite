/** @jsxImportSource preact */
import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { SearchTrigger } from "./SearchTrigger";
import { SearchModal } from "./SearchModal";
import type { SearchResultItem } from "../../shared/contract";

interface AppProps {
  endpoint: string;
  onOpen: (item: SearchResultItem) => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return !!target.closest("[contenteditable='true']");
}

export function App({ endpoint, onOpen }: AppProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const openModal = useCallback(() => setOpen(true), []);
  const closeModal = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (open) return;
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
      openModal();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, openModal]);

  return (
    <>
      <SearchTrigger ref={triggerRef} onOpen={openModal} />
      {open ? <SearchModal endpoint={endpoint} onClose={closeModal} onOpen={onOpen} /> : null}
    </>
  );
}
