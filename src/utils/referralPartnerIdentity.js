const text = value => typeof value === "string" ? value.trim() : "";

export function referralPartnerIdentity(record = {}) {
  const sources = [record.user, record.account, record.legacyUser, record].filter(value => value && typeof value === "object");
  const named = source => [source.profile?.firstName, source.profile?.lastName].map(text).filter(Boolean).join(" ") ||
    text(source.profile?.name) || text(source.displayName) || text(source.fullName) || text(source.name) ||
    [source.firstName, source.lastName].map(text).filter(Boolean).join(" ");
  const name = sources.map(named).find(Boolean);
  const email = sources.map(source => text(source.email)).find(Boolean) || "";
  const phone = sources.map(source => text(source.phone || source.mobile)).find(Boolean) || "";
  return { name: name || email || phone || "Name unavailable", email, phone, contact: email || phone || "Contact unavailable" };
}
