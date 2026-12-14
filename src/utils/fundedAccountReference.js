const instantRecordId = /^ACGI-[a-f0-9]{64}-[1-3]$/i;
const institutionalRecordId = /^ACG-P-[a-f0-9]{32}$/i;
export const isInstitutionalAccount = account => Boolean(account?.institutional || institutionalRecordId.test(account?.accountId));

export function fundedAccountReference(account, empty = "—") {
  const accountId = account?.accountId;
  if (isInstitutionalAccount(account)) {
    const code = account.platformAccountCode
      || account.platformAccounts?.find(record => record.platformAccountId === account.platformAccountId)?.accountCode;
    if (typeof code === "string" && /^[A-Z0-9][A-Z0-9 -]{0,20}$/i.test(code)) return code;
    return account.challengeType === "TWO_STEP" ? "2-Step Challenge" : "Challenge Account";
  }
  if (account?.accountMode === "INSTANT" || instantRecordId.test(accountId)) {
    const code = account.platformAccountCode
      || account.platformAccounts?.find(record => record.platformAccountId === account.platformAccountId)?.accountCode;
    return code && !instantRecordId.test(code) ? code : "Instant Account";
  }
  return accountId || empty;
}
