/** Whose move the next action is (server/projectRows.ts in the classic app). */
export type ActionTone = "contractor" | "employee" | "none";

/** One RFP or contract on the contractor's record. Text is "" when blank. */
export type ContractorProjectRow = {
  id: string;
  project: string;
  /** The linked CapEx or R&M project's ticket number, or "". */
  ticketNumber: string;
  /** Earlier ticket numbers after a project conversion, space separated, or "". */
  formerTicketNumbers: string;
  /** RFP status label, e.g. "Contract signed". */
  status: string;
  /** RFP status export value, e.g. "contractSigned"; picks the status pill. */
  statusValue: string;
  /** Agreed outside FacilIQ and recorded by the org (wdxg9fj2ny); missing reads as false. */
  recordedOutside?: boolean;
  asset: string;
  propertyName: string;
  propertyAddress: string;
  /** Plain text, one line. */
  description: string;
  contractAmount: number | null;
  /** MM/DD/YYYY or "". */
  expectedCompletion: string;
  /** "Name, MM/DD/YYYY h:mm:ssAM zone" when signed, else "". */
  jobComplete: string;
  invoiceSent: string;
  /** Comma-separated invoice numbers. */
  invoiceNums: string;
  nextAction: string;
  actionTone: ActionTone;
  /** Signed complete, paid, lost or rejected. */
  closed: boolean;
  /** RFP entry link, back to this tab when saved. */
  viewUrl: string;
};

export interface ContractorProjectsPayload {
  rows: ContractorProjectRow[];
  error?: string | null;
}
