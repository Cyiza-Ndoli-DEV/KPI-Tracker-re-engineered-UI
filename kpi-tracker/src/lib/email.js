export const examples = {
  RecipientName: 'Sarah', EmployeeName: 'John', AdminName: 'Grace', ManagerName: 'Peter',
  ReviewerName: 'Grace', OrganizationName: 'Pahappa', CycleName: 'FY 2026',
  GoalName: 'Grow revenue', GoalOrKPIName: 'Grow revenue', KPIName: 'New contracts',
  Target: '20', Achieved: '15', Remaining: '5', Value: '3', Progress: '75',
  ActualProgress: '75', ExpectedProgress: '80', ContributionPercentage: '25',
  OldPercentage: '20', NewPercentage: '25', OldTarget: '16', NewTarget: '20',
  StartDate: '1 Jan 2026', EndDate: '31 Dec 2026', Deadline: '31 Dec 2026',
  UpdateDate: '10 Dec 2026', LastUpdate: '10 Dec 2026', EffectiveDate: '1 Dec 2026',
  OldDeadline: '15 Dec 2026', NewDeadline: '31 Dec 2026', ResetDate: '2 Dec 2026',
  ExpiryDateTime: '14 Dec 2026 17:00', StoppedDate: '20 Dec 2026', DaysRemaining: '7',
  Reason: 'The team allocation changed.', RejectionReason: 'The original value was verified.',
  Category: 'Teamwork', KeeperTestCount: '2', OrgFitCount: '3', PendingCount: '5',
  PersonalKPIList: 'New contracts — 20 due 31 Dec 2026',
  OutstandingKPIList: 'New contracts — 15 of 20, updated 10 Dec 2026',
  ActionURL: 'https://example.org/#/my-kpis',
}

export function mergeEmail(text, values) {
  return text.replace(/\{\{(\w+)\}\}/g, (token, key) =>
    Object.hasOwn(values, key) && values[key] != null ? values[key] : token)
}

export const hasUnfilledFields = text => /[{}]/.test(text)
