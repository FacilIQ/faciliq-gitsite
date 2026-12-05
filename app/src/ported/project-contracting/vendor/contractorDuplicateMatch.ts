// @ts-nocheck
// Vendored from faciliq-relate-apps apps/merge-reports/vanilla/shared/contractorDuplicateMatch.ts (comments and types stripped,
// GitSite port edits applied by the vendoring script). Do not edit by hand: change the classic file
// and vendor again.
const SUFFIXES = /* @__PURE__ */ new Set([
  "llc",
  "inc",
  "incorporated",
  "ltd",
  "limited",
  "co",
  "corp",
  "corporation",
  "company",
  "pllc",
  "lp",
  "llp",
  "plc",
  "the",
  "and",
  "of"
]);
const GENERIC_WORDS = /* @__PURE__ */ new Set([
  "construction",
  "contracting",
  "contractor",
  "contractors",
  "builders",
  "building",
  "build",
  "services",
  "service",
  "solutions",
  "systems",
  "group",
  "enterprises",
  "enterprise",
  "industries",
  "international",
  "national",
  "american",
  "america",
  "general",
  "commercial",
  "residential",
  "home",
  "homes",
  "property",
  "properties",
  "maintenance",
  "management",
  "repair",
  "repairs",
  "roofing",
  "plumbing",
  "electric",
  "electrical",
  "mechanical",
  "hvac",
  "heating",
  "cooling",
  "air",
  "painting",
  "paving",
  "landscaping",
  "lawn",
  "cleaning",
  "security",
  "fire",
  "doors",
  "door",
  "glass",
  "concrete",
  "supply",
  "pro",
  "pros",
  "professional",
  "professionals",
  "partners",
  "associates",
  "us",
  "usa",
  "north",
  "south",
  "east",
  "west",
  "new",
  "best",
  "quality",
  "premier",
  "express",
  "total",
  "first",
  "one",
  "all",
  "pest",
  "control"
]);
const FREE_MAIL = /* @__PURE__ */ new Set([
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "aol.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "comcast.net",
  "att.net",
  "sbcglobal.net",
  "verizon.net",
  "ymail.com",
  "protonmail.com",
  "proton.me",
  "mail.com",
  "gmx.com",
  "cox.net",
  "charter.net",
  "bellsouth.net",
  "example.com"
]);
function nameTokens(value) {
  const words = String(value ?? "").toLowerCase().replace(/&/g, " and ").replace(/'/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const joined = [];
  let run = "";
  for (const w of words) {
    if (w.length === 1 && /[a-z]/.test(w)) {
      run += w;
      continue;
    }
    if (run) joined.push(run);
    run = "";
    joined.push(w);
  }
  if (run) joined.push(run);
  return joined.filter((w) => !SUFFIXES.has(w));
}
function squashName(value) {
  return nameTokens(value).join("");
}
function distinctiveTokens(tokens) {
  return tokens.filter((t) => !GENERIC_WORDS.has(t) && (t.length >= 3 || /\d/.test(t)));
}
function initials(tokens) {
  return tokens.map((t) => t[0]).join("");
}
function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}
function emailDomain(value) {
  const email = normalizeEmail(value);
  const at = email.lastIndexOf("@");
  return at > 0 ? email.slice(at + 1) : "";
}
function normalizePhone(value) {
  const digits = String(value ?? "").replace(/\D+/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}
const STREET_WORDS = {
  street: "st",
  avenue: "ave",
  av: "ave",
  road: "rd",
  drive: "dr",
  boulevard: "blvd",
  lane: "ln",
  court: "ct",
  circle: "cir",
  place: "pl",
  parkway: "pkwy",
  highway: "hwy",
  terrace: "ter",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  northeast: "ne",
  northwest: "nw",
  southeast: "se",
  southwest: "sw"
};
function normalizeStreet(value) {
  const firstLine = String(value ?? "").split(/\r?\n|,/)[0] || "";
  const words = firstLine.toLowerCase().replace(/#/g, " suite ").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const cut = words.findIndex((w) => w === "suite" || w === "ste" || w === "unit" || w === "apt");
  const kept = (cut >= 0 ? words.slice(0, cut) : words).map((w) => STREET_WORDS[w] || w);
  if (!kept.length || !/\d/.test(kept[0])) return "";
  return kept.join(" ");
}
function nameReasons(input, other) {
  const strong = [];
  const possible = [];
  const a = nameTokens(input);
  const b = nameTokens(other);
  if (!a.length || !b.length) return { strong, possible };
  const sa = a.join("");
  const sb = b.join("");
  if (sa === sb) {
    strong.push("Same name");
    return { strong, possible };
  }
  const shorter = sa.length <= sb.length ? sa : sb;
  const longer = sa.length <= sb.length ? sb : sa;
  if (shorter.length >= 5 && longer.includes(shorter)) {
    strong.push("Name contains the other name");
    return { strong, possible };
  }
  const ia = initials(a);
  const ib = initials(b);
  const acronym = b.length >= 2 && a.some((t) => t.length >= 2 && t.length <= 5 && t === ib) || a.length >= 2 && b.some((t) => t.length >= 2 && t.length <= 5 && t === ia);
  if (acronym) possible.push("Name matches the other's initials");
  const db = new Set(distinctiveTokens(b));
  const shared = distinctiveTokens(a).filter((t) => db.has(t));
  if (shared.length) possible.push(`Shares the word${shared.length > 1 ? "s" : ""} "${shared.join('", "')}"`);
  return { strong, possible };
}
function findDuplicates(input, rows) {
  const email = normalizeEmail(input.email);
  const domain = emailDomain(email);
  const companyDomain = domain && !FREE_MAIL.has(domain) ? domain : "";
  const phone = normalizePhone(input.phone);
  const street = normalizeStreet(input.address);
  const matches = [];
  for (const row of rows) {
    const strong = [];
    const possible = [];
    const names = nameReasons(input.name, row.name);
    strong.push(...names.strong);
    possible.push(...names.possible);
    if (!names.strong.length && row.legalName && row.legalName !== row.name) {
      const legal = nameReasons(input.name, row.legalName);
      strong.push(...legal.strong.map((r) => r + " (legal name)"));
      possible.push(...legal.possible.map((r) => r + " (legal name)"));
    }
    const rowEmails = [row.primaryEmail, ...row.contactEmails].map(normalizeEmail).filter(Boolean);
    if (email && rowEmails.includes(email)) {
      strong.push(normalizeEmail(row.primaryEmail) === email ? "Same primary email" : "Email is already a contact");
    } else if (companyDomain && rowEmails.some((e) => emailDomain(e) === companyDomain)) {
      possible.push(`Same email domain (@${companyDomain})`);
    }
    if (phone && [row.phone, ...row.contactPhones].map(normalizePhone).includes(phone)) {
      strong.push("Same phone number");
    }
    if (street && normalizeStreet(row.address) === street) {
      possible.push("Same street address");
    }
    if (!strong.length && !possible.length) continue;
    matches.push({
      row,
      strength: strong.length ? "strong" : "possible",
      reasons: [...strong, ...possible],
      score: strong.length * 10 + possible.length
    });
  }
  return matches.sort((x, y) => y.score - x.score || x.row.name.localeCompare(y.row.name));
}
export {
  emailDomain,
  findDuplicates,
  nameTokens,
  normalizeEmail,
  normalizePhone,
  normalizeStreet,
  squashName
};
