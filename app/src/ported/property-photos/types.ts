/** Where a photo was attached. */
export type SourceKind = "property" | "project" | "rm" | "siteEvaluation";

/** One Global Photos row on this property, with the record it was attached to. Text is "" when blank. */
export type PhotoRow = {
  id: string;
  /** The file's download URL (permUrl). */
  url: string;
  /** A small image for the table; "" for a PDF or when the platform gives none. */
  thumbUrl: string;
  fileName: string;
  isPdf: boolean;
  kind: SourceKind;
  /** "Project — Roof Replacement", "Site Evaluation — Monthly Audit 03/02/2026", … */
  sourceLabel: string;
  /** The source record's page; "" when the platform gives none. */
  sourceUrl: string;
  /** "Before", "After", or "" when the photo is not classified. */
  photoType: string;
  /** Date attached (the photo entry's created date), MM/DD/YYYY in the user's time zone. */
  date: string;
  /** The same moment in epoch millis, for newest-first order. */
  createdMs: number;
};

export interface PhotosTabPayload {
  rows: PhotoRow[];
  error?: string | null;
}
