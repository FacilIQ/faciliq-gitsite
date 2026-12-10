/*
 * Classic's text formats (the manifest field's textFormat: PHONE, STATE, ZIP, URL, EMAIL), ported
 * from the platform's FormValidator scripts (jslib validateformattednumeric.js, validatestate.js,
 * validatehttp.js). Classic reformats the value when the field changes and refuses the save with
 * the same messages; the platform refuses a value it cannot parse ("Could not set"), so the SPA
 * must send what classic would have sent.
 *
 * Options are the ones the classic edit page sets for these fields: State takes every state,
 * province, territory and armed forces code (all = true); URL allows relative paths; Phone keeps
 * an extension.
 */

export interface Formatted {
  value: string
  /** The classic message, or '' when the value is good. */
  error: string
}

const NUMERIC = '0123456789'
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const ALPHA = UPPER + UPPER.toLowerCase()
const ALPHANUMERIC = ALPHA + NUMERIC

function extract(s: string, allowed: string): string {
  let out = ''
  for (const c of s) if (allowed.includes(c)) out += c
  return out
}

// ---------------------------------------------------------------- phone
const PHONE_PAD = 'QZ |   |ABC|DEF|GHI|JKL|MNO|PRS|TUV|WXY'

function cleanPhone(t: string): string {
  let n = extract(t, NUMERIC + ALPHA).toUpperCase()
  if (n.charAt(0) === '1' && n.length > 10) n = n.substring(1)
  let out = ''
  for (let e = 0; e < n.length; e++) {
    const s = n.charAt(e)
    if (NUMERIC.includes(s)) out += s
    else if (e < 10) out += String(PHONE_PAD.indexOf(s) >> 2)
  }
  return out
}

function formatPhone(t: string): string {
  const e = t.length
  let s = ''
  if (e > 0) s += '(' + t.substring(0, 3)
  if (e > 3) s += ') ' + t.substring(3, 6)
  if (e > 6) s += '-' + t.substring(6, 10)
  if (e > 10) s += 'x' + t.substring(10)
  return s
}

function phone(v: string): Formatted {
  const t = cleanPhone(v)
  const value = formatPhone(t)
  if (t.length < 10) return { value, error: 'Phone numbers must contain at least 10 digits (including area code).' }
  const bad = t.charAt(0) === '0' || t.charAt(0) === '1' || t.charAt(3) === '0' || t.charAt(3) === '1'
  if (t.length >= 6 && bad) return { value, error: 'Area codes and prefixes cannot begin with 0 or 1' }
  return { value, error: '' }
}

// ---------------------------------------------------------------- state
const STATES: Record<string, string> = {}
const ABREV: Record<string, string> = {}
function add(code: string, name: string, ...prefixes: string[]): void {
  STATES[code] = name
  for (const p of prefixes) ABREV[p] = code
}
add('AB', 'Alberta', 'ALB'); add('AK', 'Alaska', 'ALAS'); add('AL', 'Alabama', 'ALAB'); add('AR', 'Arkansas', 'ARK')
add('AS', 'American Samoa', 'AME', 'SAM'); add('AZ', 'Arizona', 'ARI'); add('BC', 'British Columbia', 'BRI')
add('CA', 'California', 'CAL'); add('CO', 'Colorado', 'COL'); add('CT', 'Connecticut', 'CON')
add('DC', 'District of Columbia', 'DIS'); add('DE', 'Delaware', 'DEL'); add('FM', 'Federated States of Micronesia', 'FED', 'MICR')
add('FL', 'Florida', 'FLO'); add('GA', 'Georgia', 'GEO'); add('GU', 'Guam', 'GUA'); add('HI', 'Hawaii', 'HAW')
add('IA', 'Iowa', 'IOW'); add('ID', 'Idaho', 'IDA'); add('IL', 'Illinois', 'ILL'); add('IN', 'Indiana', 'IND')
add('KS', 'Kansas', 'KAN'); add('KY', 'Kentucky', 'KEN'); add('LA', 'Louisianna', 'LOU'); add('MH', 'Marshall Islands', 'MARS')
add('MA', 'Massachusetts', 'MAS'); add('MB', 'Manitoba', 'MAN'); add('MD', 'Maryland', 'MARY'); add('ME', 'Maine', 'MAI')
add('MI', 'Michigan', 'MICH'); add('MN', 'Minnesota', 'MINN'); add('MO', 'Missouri', 'MISSO')
add('MP', 'Northern Mariana Islands', 'NORTHE', 'MARI'); add('MS', 'Mississippi', 'MISSI'); add('MT', 'Montana', 'MON')
add('NB', 'New Brunswick', 'NEWB'); add('NE', 'Nebraska', 'NEB'); add('NF', 'Newfoundland', 'NEWF'); add('NH', 'New Hampshire', 'NEWH')
add('NJ', 'New Jersey', 'NEWJ'); add('NM', 'New Mexico', 'NEWM'); add('NC', 'North Carolina', 'NCA', 'NORTHC')
add('ND', 'North Dakota', 'NDA', 'NORTHD'); add('NS', 'Nova Scotia', 'NOV'); add('NT', 'Nunavut', 'NUN'); add('NV', 'Nevada', 'NEV')
add('NY', 'New York', 'NEWY'); add('OH', 'Ohio', 'OHI'); add('OK', 'Oklahoma', 'OKL'); add('ON', 'Ontario', 'ONT')
add('OR', 'Oregon', 'ORE'); add('PW', 'Palau', 'PAL'); add('PA', 'Pennsylvania', 'PEN'); add('PE', 'Prince Edward Island', 'PRI')
add('PR', 'Puerto Rico', 'PUE'); add('QC', 'Quebec', 'QUE'); add('RI', 'Rhode Island', 'RHO')
add('SC', 'South Carolina', 'SCA', 'SOUTHC'); add('SD', 'South Dakota', 'SDA', 'SOUTHD'); add('SK', 'Saskatchewan', 'SAS')
add('TN', 'Tennessee', 'TEN'); add('TX', 'Texas', 'TEX'); add('UT', 'Utah', 'UTA'); add('VA', 'Virginia', 'VIRGINIA')
add('VI', 'Virgin Islands', 'VIRGINIS'); add('VT', 'Vermont', 'VER'); add('WA', 'Washington', 'WAS'); add('WI', 'Wisconsin', 'WIS')
add('WV', 'West Virginia', 'WES', 'WVI'); add('WY', 'Wyoming', 'WYO'); add('YT', 'Yukon', 'YUK')
add('AA', 'Armed Forces Americas', 'AFAM'); add('AE', 'Armed Forces Europe', 'AFAF', 'AFC', 'AFE', 'AFM')
add('AP', 'Armed Forces Pacific', 'AFP'); add('UM', 'U.S. Minor Outlying Islands', 'USM', 'OUT', 'MINO')

function findAbrev(input: string): string | null {
  let e = extract(input.toUpperCase(), UPPER)
  if (e.length < 2) return null
  if (e.length === 2) return STATES[e] != null ? e : null
  if (e.substring(0, 11) === 'ARMEDFORCES') e = 'AF' + e.substring(11)
  const n = Math.min(e.length, 8)
  for (let l = 3; l <= n; l++) {
    const a = ABREV[e.substring(0, l)]
    if (a) return a === 'WA' && e.includes('DC') ? 'DC' : a
  }
  return null
}

function state(v: string): Formatted {
  const code = findAbrev(v)
  if (code == null) return { value: v, error: 'Please enter the name or postal abbreviation of a state, province, or U.S. territory.' }
  return { value: code, error: '' }
}

// ---------------------------------------------------------------- zip
function checkPostal(t: string): string {
  if (t.length !== 6) return 'Canadian postal codes are 6 characters long'
  for (let i = 0; i < 6; i++) {
    if (!(i % 2 === 0 ? UPPER : NUMERIC).includes(t.charAt(i))) return 'Canadian postal codes are in the format Letter/Number/Letter (space) Number/Letter/Number.'
  }
  if ('WZ'.includes(t.charAt(0))) return 'Canadian postal codes may not begin with W or Z.'
  for (let i = 0; i < 6; i += 2) if ('DFIOQU'.includes(t.charAt(i))) return 'Canadian postal codes may not contain D, F, I, O, Q or U.'
  return ''
}

function zip(v: string): Formatted {
  const s = extract(v.toUpperCase(), NUMERIC + UPPER)
  const digits = extract(s, NUMERIC)
  if (s.length > digits.length) {
    return { value: s.length > 3 ? s.substring(0, 3) + ' ' + s.substring(3) : s, error: checkPostal(s) }
  }
  const value = digits.length > 5 ? digits.substring(0, 5) + '-' + digits.substring(5) : digits
  return { value, error: digits.length !== 5 && digits.length !== 9 ? 'Zip codes must be exactly 5 or 9 digits long.' : '' }
}

// ---------------------------------------------------------------- domain, URL, email
function checkDomain(t: string): boolean {
  let numeric = true
  const parts: string[] = ['']
  let r = 0
  let port = false
  let portText = ''
  for (const c of t) {
    if (c === '.') {
      if (port) return false
      parts[++r] = ''
    } else if (ALPHA.includes(c) || c === '-') {
      if (port) return false
      numeric = false
      parts[r] += c
    } else if (NUMERIC.includes(c)) {
      if (port) portText += c
      else parts[r] += c
    } else if (c === ':') {
      if (port) return false
      port = true
      portText = ''
    } else return false
  }
  if (numeric) {
    if (r !== 3) return false
    for (const p of parts) if (p === '' || parseInt(p, 10) > 255) return false
  } else {
    if (r + 1 < 2) return false
    for (let s = 0; s <= r; s++) {
      const min = s === r ? 2 : 1
      const max = s === r ? 7 : 63
      if (parts[s].length < min || parts[s].length > max) return false
    }
  }
  return !(port && (portText === '' || parseInt(portText, 10) > 65535))
}

function checkEmail(t: string): string {
  const quoted = t.length > 3 && t.charAt(0) === '"'
  let at = quoted ? t.indexOf('"@', 1) : t.indexOf('@')
  if (at === -1) return quoted ? 'Email addresses with a quoted local part must have an @ immediately after closing the quote' : 'Email addresses must contain an @'
  if (quoted) at++
  const local = t.substring(0, at)
  const domain = t.substring(at + 1)
  if (local.length === (quoted ? 2 : 0)) return '@ cannot be the first character in an email address.'
  if (domain.length === 0) return '@ cannot be the last character in an email address.'
  if (domain.includes('@')) return 'Email address cannot contain two @ characters.'
  if (!checkDomain(domain)) return 'Invalid email domain: ' + domain
  if (!quoted && t !== extract(t, ALPHANUMERIC + ".@!$&*-=^`|~#%'+/?_{}")) return 'Email address contains invalid characters.'
  return ''
}

function url(v: string): Formatted {
  let t = v.replace(/^[ \r\n\t]+|[ \r\n\t]+$/g, '')
  if (t.toLowerCase().startsWith('mailto:')) {
    const r = checkEmail(t.substring(7))
    return { value: t, error: r ? 'Bad mailto link: ' + r : '' }
  }
  if (t.toLowerCase().startsWith('javascript:')) return { value: t, error: 'JavaScript is not allowed.' }
  if (t.charAt(0) === '/') return { value: t, error: '' }
  let n = t.indexOf('//') + 2
  if (n < 2 || n > 8) {
    t = 'http://' + t
    n = 'http://'.length
  }
  const a = t.indexOf('/', n)
  const host = t.substring(n, a === -1 ? t.length : a)
  return checkDomain(host) ? { value: t, error: '' } : { value: v, error: 'Invalid domain: ' + host }
}

// EMAIL: classic checks the browser's own type=email validity (validateEmail), not checkEmail.
const BROWSER_EMAIL = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/
function email(v: string): Formatted {
  const t = v.trim()
  return { value: t, error: BROWSER_EMAIL.test(t) ? '' : 'Please enter an email address.' }
}

/** The value classic would store, and its message, for a text field with this format. Blank passes. */
export function formatText(format: string | undefined, raw: string): Formatted {
  if (!raw || !raw.trim()) return { value: raw, error: '' }
  switch ((format || '').toUpperCase()) {
    case 'PHONE': return phone(raw)
    case 'STATE': return state(raw)
    case 'ZIP': return zip(raw)
    case 'URL': return url(raw)
    case 'EMAIL': return email(raw)
    default: return { value: raw, error: '' }
  }
}
