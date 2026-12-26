/** Turns the contact form into a saved contact, with the web platform's edit rules. */
import { z } from 'zod';
import type { Contact } from '@/src/types';
import { normalizePhone } from './phone';

/** What the form may change. The source is set once, when the contact is created. */
export type ContactEdit = Pick<Contact, 'firstName' | 'lastName' | 'company' | 'roles' | 'phones' | 'emails' | 'address' | 'language' | 'sourceDetail'> & {
  doNotContact: boolean;
};

/** One phone or email row. `was` is the saved value it started from, or null for an added row. */
export type Entry = { key: string; was: string | null; value: string };
export type ContactDraft = {
  firstName: string;
  lastName: string;
  company: string;
  roles: Contact['roles'];
  phones: Entry[];
  emails: Entry[];
  address: { street: string; city: NonNullable<Contact['address']>['city']; state: string; zip: string };
  language: Contact['language'];
  sourceDetail: string;
  doNotContact: boolean;
};

export type EditError = 'required' | 'badPhone' | 'badEmail' | 'duplicate';
/** Errors by field name, or by row key for a phone or email. */
export type EditErrors = Record<string, EditError>;

export function draftOf(c: Contact): ContactDraft {
  const rows = (kind: string, values: string[]): Entry[] => values.map((value, i) => ({ key: `${kind}${i}`, was: value, value }));
  return {
    firstName: c.firstName,
    lastName: c.lastName,
    company: c.company ?? '',
    roles: c.roles,
    phones: rows('phone', c.phones.map((p) => p.number)),
    emails: rows('email', c.emails),
    address: { street: c.address?.street ?? '', city: c.address?.city ?? null, state: c.address?.state ?? '', zip: c.address?.zip ?? '' },
    language: c.language,
    sourceDetail: c.sourceDetail ?? '',
    doNotContact: c.preferences.doNotContact,
  };
}

const orNull = (s: string) => s.trim() || null;

function readRows(rows: Entry[], parse: (value: string) => string | null, bad: EditError, errors: EditErrors) {
  const seen = new Set<string>();
  return rows.map((row) => {
    const value = row.value === row.was ? row.value : parse(row.value.trim());
    if (!row.value.trim()) errors[row.key] = 'required';
    else if (value === null) errors[row.key] = bad;
    else if (seen.has(value)) errors[row.key] = 'duplicate';
    if (value !== null) seen.add(value);
    return { was: row.was, value: value ?? '' };
  });
}

export function readDraft(draft: ContactDraft, contact: Contact): { edit: ContactEdit | null; errors: EditErrors } {
  const errors: EditErrors = {};
  if (!draft.firstName.trim()) errors.firstName = 'required';
  if (!draft.lastName.trim()) errors.lastName = 'required';
  const phones = readRows(draft.phones, normalizePhone, 'badPhone', errors);
  const emails = readRows(draft.emails, (v) => (z.string().email().safeParse(v).success ? v.toLowerCase() : null), 'badEmail', errors);
  if (Object.keys(errors).length) return { edit: null, errors };

  // The main number stays the main number; if it was corrected, the correction is; if it was removed, the first one is.
  const main = contact.phones.find((p) => p.primary)?.number;
  const primary = (phones.find((p) => p.value === main) ?? phones.find((p) => p.was !== null && p.was === main) ?? phones[0])?.value;
  const address = { street: orNull(draft.address.street), city: draft.address.city, state: orNull(draft.address.state), zip: orNull(draft.address.zip) };
  return {
    errors,
    edit: {
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      company: orNull(draft.company),
      roles: draft.roles,
      phones: phones.map((p) => ({
        id: contact.phones.find((o) => o.number === p.was)?.id,
        label: contact.phones.find((o) => o.number === p.was)?.label ?? 'Mobile',
        number: p.value,
        primary: p.value === primary,
      })),
      emails: emails.map((e) => e.value),
      address: Object.values(address).some(Boolean) ? address : null,
      language: draft.language,
      sourceDetail: orNull(draft.sourceDetail),
      doNotContact: draft.doNotContact,
    },
  };
}
