const instantRecordId = /^ACGI-[a-f0-9]{64}-[1-3]$/i;

export function fundedAccountReference(account, empty = "—") {
  const accountId = account?.accountId;
  if (account?.accountMode === "INSTANT" || instantRecordId.test(accountId)) {
    const code = account.platformAccountCode
      || account.platformAccounts?.find(record => record.platformAccountId === account.platformAccountId)?.accountCode;
    return code && !instantRecordId.test(code) ? code : "Instant Account";
  }
  return accountId || empty;
}
