/** One staff user, as the Staff User Logins report shows them. Text is "" when blank. */
export type LoginRow = {
  /** Staff record id. */
  id: string;
  name: string;
  /** The user's record link; "" when unknown. */
  viewUrl: string;
  email: string;
  /** Titles on the user's active profiles, comma separated. */
  title: string;
  /** Most recent session start (ISO instant), or "" when the user never logged in. */
  lastLogin: string;
  /** Sessions started in the rolling previous 30 days. */
  logins: number;
};

export interface LoginsPayload {
  rows: LoginRow[];
  /** ISO instant counting started, while that is less than 30 days ago; null after that. */
  trackingSince: string | null;
  /** True when the viewer's level may not see the report (single property, or no title). */
  denied?: boolean;
  error?: string | null;
}
