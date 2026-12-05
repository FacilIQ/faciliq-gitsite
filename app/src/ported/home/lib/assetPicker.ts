// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/assetPicker.ts (unchanged).
// Grouped asset picker used by Property Summary, Capex Details, and R&M Details.
// Each page keeps its own confirm/create request. This only builds and drives the dialog.

export type AssetPick = {
  assetId: string | null;
  /** The property's display name (HVAC 2). Falls back to assetName, the default asset's name. */
  asset?: string;
  assetName?: string;
  defaultAssetId?: string;
};

export type AssetSection = {
  section?: string;
  assets?: AssetPick[];
};

export type AssetLocation = {
  location?: string;
  sections?: AssetSection[];
};

export type AssetGroup = {
  group?: string;
  buildingId?: string;
  locations?: AssetLocation[];
};

export type AssetTree = {
  groups?: AssetGroup[];
};

export type PickedAsset = {
  assetId: string;
  buildingId: string;
  defaultId: string;
};

function escapeAssetText(value: unknown): string {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function assetFoldHtml(name: string, count: number, innerHtml: string): string {
  return `<div class="assetFold">
    <button type="button" class="assetFoldHead" aria-expanded="true">
      <span class="assetFoldChevron" aria-hidden="true"></span>
      <span class="assetFoldName">${escapeAssetText(name)}</span>
      <span class="assetFoldCount">${count}</span>
    </button>
    <div class="assetFoldBody">${innerHtml}</div>
  </div>`;
}

function assetRowHtml(asset: AssetPick, buildingId: string | undefined): string {
  const assetId = asset.assetId == null ? "null" : asset.assetId;
  return `<label class="rmAsset" data-buildingid="${escapeAssetText(buildingId)}" data-assetid="${escapeAssetText(assetId)}" data-defaultid="${escapeAssetText(asset.defaultAssetId)}">
    <input type="radio" name="assetPick" />
    <span>${escapeAssetText(asset.asset || asset.assetName)}</span>
  </label>`;
}

export function assetPickerHtml(assetJson: AssetTree): string {
  const groups = assetJson.groups || [];
  const showBuildings = groups.length > 1;

  const sectionsHtml = (sections: AssetSection[] | undefined, buildingId: string | undefined) =>
    (sections || [])
      .map((section) => {
        const assets = section.assets || [];
        const rows = assets.map((asset) => assetRowHtml(asset, buildingId)).join("");
        return assetFoldHtml(section.section || "Assets", assets.length, rows);
      })
      .join("");

  const locationsHtml = (locations: AssetLocation[] | undefined, buildingId: string | undefined) =>
    (locations || [])
      .map((location) => {
        const inner = sectionsHtml(location.sections, buildingId);
        if (!location.location) return inner;
        const count = (location.sections || []).reduce(
          (total, section) => total + (section.assets || []).length,
          0,
        );
        return assetFoldHtml(location.location, count, inner);
      })
      .join("");

  const list = groups
    .map((group) => {
      const inner = locationsHtml(group.locations, group.buildingId);
      if (!showBuildings) return inner;
      const count = (group.locations || []).reduce(
        (total, location) =>
          total +
          (location.sections || []).reduce(
            (sectionTotal, section) => sectionTotal + (section.assets || []).length,
            0,
          ),
        0,
      );
      return assetFoldHtml(group.group || "Property", count, inner);
    })
    .join("");

  return `<div class="assetPicker">
    <div class="assetPickerBar">
      <input id="assetSearch" type="search" placeholder="Search assets" autocomplete="off" />
      <button type="button" class="assetPickerExpand">Collapse all</button>
    </div>
    <div class="assetPickerSelected hide">Selected: <strong></strong></div>
    <div class="assetList" role="radiogroup" aria-label="Assets">${list || "<div class='assetPickerEmpty'>No assets</div>"}</div>
  </div>`;
}

function setAssetFoldOpen(fold: Element, open: boolean): void {
  const head = fold.querySelector(":scope > .assetFoldHead");
  const body = fold.querySelector(":scope > .assetFoldBody");
  if (!head || !body) return;
  head.setAttribute("aria-expanded", open ? "true" : "false");
  body.classList.toggle("hide", !open);
}

export function bindAssetPicker(popup: ParentNode, confirmButton: { disabled: boolean }): void {
  const search = popup.querySelector("#assetSearch") as HTMLInputElement | null;
  const expandButton = popup.querySelector(".assetPickerExpand");
  const list = popup.querySelector(".assetList");
  const selectedLine = popup.querySelector(".assetPickerSelected");
  const selectedName = selectedLine?.querySelector("strong");
  if (!search || !expandButton || !list || !selectedLine || !selectedName) return;
  confirmButton.disabled = true;

  const refreshExpandLabel = () => {
    const folds = Array.from(popup.querySelectorAll(".assetFold")).filter(
      (fold) => !fold.classList.contains("hide"),
    );
    const anyClosed = folds.some(
      (fold) => fold.querySelector(":scope > .assetFoldHead")?.getAttribute("aria-expanded") !== "true",
    );
    expandButton.textContent = anyClosed ? "Expand all" : "Collapse all";
  };

  const applyFilter = (query: string) => {
    const text = query.trim().toLowerCase();
    const folds = Array.from(popup.querySelectorAll(".assetFold"));
    const rows = Array.from(popup.querySelectorAll(".rmAsset"));
    if (!text) {
      rows.forEach((row) => row.classList.remove("hide"));
      folds.forEach((fold) => {
        fold.classList.remove("hide");
        setAssetFoldOpen(fold, true);
      });
      refreshExpandLabel();
      return;
    }

    rows.forEach((row) => {
      row.classList.toggle("hide", !(row.textContent || "").toLowerCase().includes(text));
    });
    folds.forEach((fold) => {
      const name = fold.querySelector(":scope > .assetFoldHead .assetFoldName")?.textContent || "";
      if (name.toLowerCase().includes(text)) {
        fold.querySelectorAll(".rmAsset").forEach((row) => row.classList.remove("hide"));
      }
    });
    folds.slice().reverse().forEach((fold) => {
      const visible = Array.from(fold.querySelectorAll(".rmAsset")).some((row) => !row.classList.contains("hide"));
      fold.classList.toggle("hide", !visible);
      if (visible) setAssetFoldOpen(fold, true);
    });
    refreshExpandLabel();
  };

  list.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const head = target?.closest(".assetFoldHead");
    if (!head || !list.contains(head)) return;
    const fold = head.parentElement;
    if (!fold) return;
    setAssetFoldOpen(fold, head.getAttribute("aria-expanded") !== "true");
    refreshExpandLabel();
  });

  list.addEventListener("change", (event) => {
    const target = event.target as HTMLInputElement | null;
    if (!target || target.name !== "assetPick") return;
    list.querySelectorAll(".rmAsset.is-selected").forEach((row) => row.classList.remove("is-selected"));
    const row = target.closest(".rmAsset");
    if (!row) return;
    row.classList.add("is-selected");
    selectedName.textContent = row.querySelector("span")?.textContent || "";
    selectedLine.classList.remove("hide");
    confirmButton.disabled = false;
  });

  search.addEventListener("input", () => applyFilter(search.value));
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });

  expandButton.addEventListener("click", () => {
    const opening = expandButton.textContent === "Expand all";
    popup.querySelectorAll(".assetFold").forEach((fold) => {
      if (!fold.classList.contains("hide")) setAssetFoldOpen(fold, opening);
    });
    refreshExpandLabel();
  });

  search.focus();
}

export function readPickedAsset(root: ParentNode): PickedAsset | null {
  const checked = root.querySelector('.asset-picker input[name="assetPick"]:checked');
  const row = checked?.parentElement as HTMLElement | null;
  if (!row) return null;
  const data = row.dataset;
  return {
    assetId: data.assetid || "",
    buildingId: data.buildingid === "none" ? "" : data.buildingid || "",
    defaultId: data.defaultid || "",
  };
}
