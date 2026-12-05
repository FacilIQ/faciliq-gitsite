/** One site evaluation. Text is "" when blank. */
export type SiteEvalRow = {
  id: string;
  viewUrl: string;
  /** Date (creationDate), MM/DD/YYYY. */
  date: string;
  evaluationType: string;
  createdBy: string;
  propertyName: string;
  propertyNumber: string;
  propertyCategory: string;
  ownershipEntity: string;
  /** Names of the property's connected users, for the User filter. */
  connectedUsers: string;
  passFail: string;
  /** Color the stored Pass/Fail HTML gave the text, e.g. "red"; "" for none. */
  passFailColor: string;
  passFailTotals: string;
  additionalComments: string;
  /** "Name, MM/DD/YYYY" when signed. */
  submitted: string;
  completed: string;
};

export interface SiteEvalsPayload {
  rows: SiteEvalRow[];
  units: Array<{ id: string; name: string }>;
  unit: string;
  from: string;
  to: string;
  users: string[];
  error?: string | null;
}
