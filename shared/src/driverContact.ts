/**
 * The driver of a dispatch, ready to call or write (José 26/12: his phone and license, to call him or write him on
 * WhatsApp; designs pm-02 and pm-03). Portal sends the phone as people type it: a Peruvian mobile
 * without its country code gets 51, a landline calls but has no WhatsApp. PURE: app and web.
 */
export type DriverContact = { name: string; initials: string; plate?: string; phone?: string; license?: string; callUrl?: string; whatsappUrl?: string };

const PERU_CODE = '51';
const PERU_MOBILE_DIGITS = 9;
const PERU_MOBILE_FIRST = '9';
const INTERNATIONAL_PREFIX = '00';
/** Fewer digits than this is no number to dial. */
const DIAL_MIN_DIGITS = 6;
/** A number with this many digits already carries its country code. */
const WITH_CODE_MIN_DIGITS = 10;
const DRIVER_FALLBACK_NAME = 'Chofer';

const digitsOf = (phone: string): string => phone.replace(/\D/g, '');
const isPeruMobile = (digits: string): boolean => digits.length === PERU_MOBILE_DIGITS && digits.startsWith(PERU_MOBILE_FIRST);

/** The number with its country code, digits only; `undefined` for a landline or anything too short. */
function internationalDigitsOf(phone: string): string | undefined {
  const digits = digitsOf(phone);
  if (phone.trim().startsWith('+')) return digits.length >= WITH_CODE_MIN_DIGITS ? digits : undefined;
  if (digits.startsWith(INTERNATIONAL_PREFIX)) return internationalDigitsOf(`+${digits.slice(INTERNATIONAL_PREFIX.length)}`);
  if (isPeruMobile(digits)) return `${PERU_CODE}${digits}`;
  return digits.length >= WITH_CODE_MIN_DIGITS && !digits.startsWith('0') ? digits : undefined;
}

/** «https://wa.me/51987654321»: only a mobile has WhatsApp. */
export const whatsappUrlOf = (phone: string): string | undefined => {
  const digits = internationalDigitsOf(phone);
  return digits ? `https://wa.me/${digits}` : undefined;
};

/** «tel:+51987654321» for a mobile, «tel:014567890» for a landline as written. */
export function telUrlOf(phone: string): string | undefined {
  const international = internationalDigitsOf(phone);
  if (international) return `tel:+${international}`;
  const digits = digitsOf(phone);
  return digits.length >= DIAL_MIN_DIGITS ? `tel:${digits}` : undefined;
}

/** «+51 987 654 321» for a Peruvian mobile; any other number reads as Portal wrote it. */
export function phoneLabelOf(phone: string): string {
  const international = internationalDigitsOf(phone);
  const local = international?.startsWith(PERU_CODE) ? international.slice(PERU_CODE.length) : undefined;
  return local && isPeruMobile(local) ? `+${PERU_CODE} ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : phone.trim();
}

/** «JQ» for «Julio Quispe Huamán»: the avatar of the driver's card. */
export const driverInitialsOf = (name: string): string =>
  name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0).toUpperCase()).join('');

type DriverFields = { driver?: string; driverPhone?: string; driverLicense?: string; plate?: string };

/** The phone only when there is something to dial: a note in words is no phone (pm-03 then, never a fake button). */
function phoneFieldsOf(phone: string | undefined): Pick<DriverContact, 'phone' | 'callUrl' | 'whatsappUrl'> {
  const callUrl = phone ? telUrlOf(phone) : undefined;
  if (!phone || !callUrl) return {};
  const whatsappUrl = whatsappUrlOf(phone);
  return { phone: phoneLabelOf(phone), callUrl, ...(whatsappUrl ? { whatsappUrl } : {}) };
}

/** The card of the dispatch's driver; `undefined` when Portal says nothing about who drove. */
export function driverContactOf(fields: DriverFields): DriverContact | undefined {
  const phone = phoneFieldsOf(fields.driverPhone);
  if (!fields.driver && !phone.callUrl && !fields.driverLicense) return undefined;
  const name = fields.driver ?? DRIVER_FALLBACK_NAME;
  return { name, initials: driverInitialsOf(name), ...(fields.plate ? { plate: fields.plate } : {}), ...(phone.phone ? { phone: phone.phone } : {}), ...(fields.driverLicense ? { license: fields.driverLicense } : {}), ...(phone.callUrl ? { callUrl: phone.callUrl } : {}), ...(phone.whatsappUrl ? { whatsappUrl: phone.whatsappUrl } : {}) };
}

/** What the card says without a phone (pm-03): no buttons to fake. */
export const NO_DRIVER_PHONE = { title: 'Sin teléfono del chofer', hint: 'Agrégalo en el despacho para poder llamarlo' } as const;
