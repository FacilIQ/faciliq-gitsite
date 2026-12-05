// From faciliq-relate-apps incident-reports-report/server/irRows.ts: the four Incident Reports
// pages, keyed by the `_altId` each classic page has. The server picks one from the page id `_id`.

export const IR_VIEWS = {
  incidentReportsAll: { label: "Incident Reports" },
  incidentReportsHighPriority: { label: "High Priority Incident Reports" },
  incidentReportsInsurance: { label: "Insurance Related Incident Reports" },
  incidentReportsPending: { label: "Pending Approvals" },
} as const;

export type IrView = keyof typeof IR_VIEWS;
