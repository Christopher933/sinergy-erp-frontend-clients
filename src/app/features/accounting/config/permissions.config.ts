export const ACCOUNTING_PERMISSIONS = {
  viewMenu: 'accounting:ViewMenu',
  read: 'accounting:Read',
  manageReceivables: 'accounting:ManageReceivables',
  /** Autoriza crédito; también cambia los envíos de estado de cuenta de cualquier cliente. */
  approveCredit: 'accounting:ApproveCredit',
} as const;

export type AccountingPermission = typeof ACCOUNTING_PERMISSIONS[keyof typeof ACCOUNTING_PERMISSIONS];
