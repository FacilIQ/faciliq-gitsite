/** A file link from an entry's document field, as name and URL (URL is a classic-site path). */
export interface DocumentLink {
  name: string;
  url: string;
}

/** One deposit. Text is "" and amounts null when blank. */
export type DepositRow = {
  id: string;
  /** Deposit entry link on the classic site. */
  viewUrl: string;
  propertyName: string;
  propertyNumber: string;
  ticketNumber: string;
  /** Creation Date (depositDate), MM/DD/YYYY. */
  date: string;
  cashTotal: number | null;
  checkTotal: number | null;
  depositTotal: number | null;
  documents: DocumentLink[];
};

export interface DepositsPayload {
  rows: DepositRow[];
  /** yyyy-mm-dd. */
  from: string;
  to: string;
  error?: string | null;
}

/** One financial summary (MIMO graph). Text is "" when blank. */
export type SummaryRow = {
  id: string;
  /** Entry link on the classic site. */
  viewUrl: string;
  propertyName: string;
  propertyNumber: string;
  ticketNumber: string;
  /** Creation Date (financialSummaryDate), MM/DD/YYYY. */
  date: string;
  documents: DocumentLink[];
};

export interface SummariesPayload {
  rows: SummaryRow[];
  /** yyyy-mm-dd. */
  from: string;
  to: string;
  error?: string | null;
}
