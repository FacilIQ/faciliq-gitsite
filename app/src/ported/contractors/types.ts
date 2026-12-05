export type ContractorStatus = "Approved" | "Not Approved" | "Pending" | "";

/** One contractor, as the Contractors list shows it. Text is "" when blank. */
export type ContractorRow = {
  /** Record id. */
  id: string;
  company: string;
  vendorCode: string;
  /** Contractor record link; "" when unknown. */
  viewUrl: string;
  status: ContractorStatus;
  phone: string;
  primaryContact: string;
  emails: string;
  state: string;
  city: string;
  /** MM/DD/YYYY or "". */
  wcInsurance: string;
  /** Names of the properties staff picked for the contractor (Selected Properties). Empty for a national vendor. */
  properties: string[];
  /** Does not log in; the org keeps its information (wdxg9fj2ny). Missing reads as uses FacilIQ. */
  recordsOnly?: boolean;
  /** National vendor: covers every property, including ones added later. */
  national: boolean;
};

export interface ContractorsPayload {
  rows: ContractorRow[];
  /** Invite Contractor link from the site navigation; "" when the org has none. */
  inviteHref: string;
  error?: string | null;
}
