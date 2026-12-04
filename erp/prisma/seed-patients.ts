import { normalizePhone } from '../src/lib/phone';

/**
 * Fake demo patients for `prisma/seed.ts` (20 rows).
 * Invented names, obviously fake phones, dental visit notes only.
 */

export const TAG_NAMES = [
  'cleaning',
  'filling',
  'extraction',
  'braces',
  'whitening',
  'implant',
] as const;

export type SeedPatient = {
  fullName: string;
  phone: string;
  sex: 'MALE' | 'FEMALE' | 'OTHER';
  birthDate: string;
  preferredLanguage: 'en' | 'am';
  doNotMessage?: boolean;
  doNotMessageReason?: string;
  active?: boolean;
  notesNonClinical?: string;
  tags: string[];
};

export const PATIENTS: SeedPatient[] = [
  { fullName: 'Hanna Tesfaye', phone: '+251 900 000 001', sex: 'FEMALE', birthDate: '1992-03-14', preferredLanguage: 'am', tags: ['cleaning'], notesNonClinical: 'Prefers morning appointments' },
  { fullName: 'Dawit Mekonnen', phone: '+251 900 000 002', sex: 'MALE', birthDate: '1988-07-22', preferredLanguage: 'am', tags: ['filling'], notesNonClinical: 'Called back to confirm visit' },
  { fullName: 'Selamawit Girma', phone: '+251 900 000 003', sex: 'FEMALE', birthDate: '1995-11-05', preferredLanguage: 'en', tags: ['extraction'], notesNonClinical: 'Referred by a family member' },
  { fullName: 'Yonas Bekele', phone: '+251 900 000 004', sex: 'MALE', birthDate: '1984-01-30', preferredLanguage: 'am', tags: ['braces'], notesNonClinical: 'Follow-up visit every month' },
  { fullName: 'Meron Alemu', phone: '+251 900 000 005', sex: 'FEMALE', birthDate: '1998-06-18', preferredLanguage: 'en', tags: ['whitening'], notesNonClinical: 'Asked about whitening options' },
  { fullName: 'Samuel Haile', phone: '+251 900 000 006', sex: 'MALE', birthDate: '1979-09-09', preferredLanguage: 'am', tags: ['implant'], notesNonClinical: 'Needs a weekend slot if possible' },
  { fullName: 'Rahel Tadesse', phone: '+251 900 000 007', sex: 'FEMALE', birthDate: '1991-12-02', preferredLanguage: 'am', tags: ['cleaning'], notesNonClinical: 'Regular 6-month cleaning' },
  { fullName: 'Bereket Solomon', phone: '+251 900 000 008', sex: 'MALE', birthDate: '1986-04-25', preferredLanguage: 'en', tags: ['filling'], notesNonClinical: 'Prefers phone call reminders' },
  { fullName: 'Lidya Kebede', phone: '+251 900 000 009', sex: 'FEMALE', birthDate: '1993-08-11', preferredLanguage: 'am', tags: ['extraction'], notesNonClinical: 'Comes with her sister' },
  { fullName: 'Henok Abebe', phone: '+251 900 000 010', sex: 'MALE', birthDate: '1990-02-17', preferredLanguage: 'en', tags: ['braces'], notesNonClinical: 'Student, prefers afternoon visits' },
  { fullName: 'Bethlehem Worku', phone: '+251 900 000 011', sex: 'FEMALE', birthDate: '1997-10-28', preferredLanguage: 'am', tags: ['whitening'], notesNonClinical: 'First visit was last month' },
  { fullName: 'Mikiyas Desta', phone: '+251 900 000 012', sex: 'MALE', birthDate: '1982-05-06', preferredLanguage: 'am', tags: ['implant'], notesNonClinical: 'Traveling next week, schedule early' },
  { fullName: 'Sara Hailu', phone: '+251 900 000 013', sex: 'FEMALE', birthDate: '2000-01-19', preferredLanguage: 'en', tags: ['cleaning'], notesNonClinical: 'University student' },
  { fullName: 'Abel Getachew', phone: '+251 900 000 014', sex: 'MALE', birthDate: '1989-11-23', preferredLanguage: 'am', tags: ['filling'], notesNonClinical: 'Usually pays by mobile money' },
  { fullName: 'Mahi Fikru', phone: '+251 900 000 015', sex: 'FEMALE', birthDate: '1996-07-04', preferredLanguage: 'am', tags: ['extraction'], notesNonClinical: 'Prefers Amharic messages' },
  { fullName: 'Nahom Assefa', phone: '+251 900 000 016', sex: 'MALE', birthDate: '1985-03-12', preferredLanguage: 'en', tags: ['braces'], notesNonClinical: 'Braces adjustment follow-up' },
  { fullName: 'Rediet Mengistu', phone: '+251 900 000 017', sex: 'FEMALE', birthDate: '1999-09-30', preferredLanguage: 'en', tags: ['whitening'], notesNonClinical: 'Asks for appointment confirmation' },
  { fullName: 'Kirubel Taye', phone: '+251 900 000 018', sex: 'MALE', birthDate: '1981-12-08', preferredLanguage: 'am', tags: ['implant'], notesNonClinical: 'Prefers late-afternoon appointments' },
  { fullName: 'Saron Yilma', phone: '+251 900 000 019', sex: 'FEMALE', birthDate: '1994-04-01', preferredLanguage: 'am', tags: ['cleaning'], notesNonClinical: 'Brought a new family member last visit' },
  { fullName: 'Eyob Demissie', phone: '+251 900 000 020', sex: 'MALE', birthDate: '1987-08-15', preferredLanguage: 'en', tags: ['filling'], notesNonClinical: 'Usually comes on Saturdays' },
];

export function seedPatientRows() {
  return PATIENTS.map((p) => ({
    fullName: p.fullName,
    phone: p.phone,
    phoneE164: normalizePhone(p.phone),
    sex: p.sex,
    birthDate: p.birthDate,
    birthDateDate: new Date(p.birthDate),
    preferredLanguage: p.preferredLanguage,
    doNotMessage: p.doNotMessage ?? false,
    doNotMessageReason: p.doNotMessageReason ?? null,
    active: p.active ?? true,
    notesNonClinical: p.notesNonClinical ?? null,
    tags: p.tags,
  }));
}

export function tagColorFor(name: string): string {
  const map: Record<string, string> = {
    cleaning: '#2563eb',
    filling: '#1d4ed8',
    extraction: '#1e40af',
    braces: '#60a5fa',
    whitening: '#93c5fd',
    implant: '#3b82f6',
  };
  return map[name] ?? '#2563eb';
}
