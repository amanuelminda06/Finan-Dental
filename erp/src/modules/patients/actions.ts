'use server';

import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { writeAudit } from '@/lib/audit';
import { ok, fail, withAuth, type ActionResult } from '@/lib/action';
import { validate, ValidationError } from '@/lib/errors';
import { storage } from '@/lib/storage';
import { getTenantId } from '@/lib/tenant-context';
import { getSettingsMap } from '@/modules/settings/queries';
import { PATIENT_ROLES } from './roles';
import { patientFormSchema, idPhotoExtension } from './schemas';
import { birthDateFromAge } from './age';
import { findPatientByPhone, findSimilarPatients } from './queries';
import {
  MAX_IMPORT_BYTES,
  MAX_TAG_LENGTH,
  MAX_TAGS_PER_PATIENT,
  parseImport,
  type ImportRow,
  type ImportValues,
} from './import';
import { tagColorFor } from './tags';
import { cancelPendingForPatient } from '@/modules/messaging';

const PATIENT_ID_PHOTO_URL_PREFIX = '/api/uploads/';

const PATIENT_ID_NO_RE = /^[A-Z]{3}[0-9]{4}$/;

function nextPatientIdNo(max: string | null): string {
  if (!max) return 'AAA0001';
  const match = max.match(/^([A-Z]{3})(\d{4})$/);
  if (!match) return 'AAA0001';
  let letters = match[1];
  let num = parseInt(match[2], 10);
  if (num < 9999) {
    num += 1;
  } else {
    num = 1;
    const chars = letters.split('');
    let i = 2;
    while (i >= 0) {
      if (chars[i] === 'Z') {
        chars[i] = 'A';
        i -= 1;
      } else {
        chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
        break;
      }
    }
    if (i < 0) throw new Error('Patient ID sequence exhausted');
    letters = chars.join('');
  }
  return `${letters}${String(num).padStart(4, '0')}`;
}

async function allocatePatientIdNo(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:patient_idno`}))`;
  const rows = await tx.$queryRaw<Array<{ idNo: string }>>`
    SELECT "idNo" FROM "Patient"
    WHERE "tenantId" = ${tenantId} AND "idNo" ~ '^[A-Z]{3}[0-9]{4}$'
    ORDER BY "idNo" DESC
    LIMIT 1
  `;
  return nextPatientIdNo(rows[0]?.idNo ?? null);
}

function readPatientForm(formData: FormData) {
  const idPhoto = formData.get('idPhoto');
  return {
    fullName: String(formData.get('fullName') ?? ''),
    phone: String(formData.get('phone') ?? ''),
    sex: String(formData.get('sex') ?? ''),
    age: String(formData.get('age') ?? ''),
    preferredLanguage: String(formData.get('preferredLanguage') ?? ''),
    notesNonClinical: String(formData.get('notesNonClinical') ?? ''),
    idNo: String(formData.get('idNo') ?? ''),
    idPhoto: idPhoto instanceof File && idPhoto.size > 0 ? idPhoto : undefined,
  };
}

async function storeIdPhoto(file: File): Promise<string> {
  const ext = idPhotoExtension(file);
  if (!ext) throw new ValidationError({ idPhoto: 'idPhotoInvalidType' });
  const key = `${await getTenantId()}/patient-id-${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await storage.put(key, buffer);
  return `${PATIENT_ID_PHOTO_URL_PREFIX}${key}`;
}

function idPhotoKeyFromUrl(url: string | null): string | null {
  if (!url || !url.startsWith(PATIENT_ID_PHOTO_URL_PREFIX)) return null;
  try {
    return decodeURIComponent(url.slice(PATIENT_ID_PHOTO_URL_PREFIX.length));
  } catch {
    return null;
  }
}

function isPrismaError(err: unknown, code: string): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;
}

const snapshot = (patient: {
  fullName: string;
  phoneE164: string;
  sex: string | null;
  birthDate: Date | null;
  preferredLanguage: string;
  notesNonClinical: string | null;
  doNotMessage: boolean;
  doNotMessageReason: string | null;
  idPhotoUrl: string | null;
  idNo: string | null;
  active: boolean;
}) => ({
  fullName: patient.fullName,
  phoneE164: patient.phoneE164,
  sex: patient.sex,
  birthDate: patient.birthDate,
  preferredLanguage: patient.preferredLanguage,
  notesNonClinical: patient.notesNonClinical,
  doNotMessage: patient.doNotMessage,
  doNotMessageReason: patient.doNotMessageReason,
  idPhotoUrl: patient.idPhotoUrl,
  idNo: patient.idNo,
  active: patient.active,
});

function toDate(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00Z`) : null;
}

async function defaultLanguage(): Promise<'en' | 'am'> {
  const map = await getSettingsMap();
  return map.default_language === 'am' ? 'am' : 'en';
}

export type PatientFormSubmit =
  | { id: string }
  /** Very similar name + same birth date exists — the UI must confirm first. */
  | { needsConfirm: true; similar: Array<{ id: string; fullName: string }> };

export async function createPatientAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult<PatientFormSubmit>> {
  return withAuth<PatientFormSubmit>(PATIENT_ROLES, async (actor) => {
    const values = validate(patientFormSchema, readPatientForm(formData));
    const confirmed = String(formData.get('confirm') ?? '') === 'true';
    const birthDate = values.age === null ? null : birthDateFromAge(values.age);
    const tenantId = await getTenantId();

    const duplicate = await findPatientByPhone(values.phone, tenantId);
    if (duplicate) return fail('phoneTaken', undefined, duplicate);

    if (!confirmed) {
      const similar = await findSimilarPatients({
        fullName: values.fullName,
        birthDate,
      });
      if (similar.length > 0) return ok({ needsConfirm: true, similar });
    }

    const language = values.preferredLanguage ?? (await defaultLanguage());
    const idPhotoUrl = values.idPhoto ? await storeIdPhoto(values.idPhoto) : null;

    let created;
    try {
      created = await prisma.$transaction(async (tx) => {
        const idNo = values.idNo || (await allocatePatientIdNo(tx, tenantId));
        return tx.patient.create({
          data: {
            tenantId,
            fullName: values.fullName,
            phoneE164: values.phone,
            sex: values.sex,
            birthDate,
            preferredLanguage: language,
            notesNonClinical: values.notesNonClinical,
            idNo,
            idPhotoUrl,
            active: true,
            createdBy: actor.id,
          },
        });
      });
    } catch (err) {
      if (isPrismaError(err, 'P2002')) {
        const existing = await findPatientByPhone(values.phone, tenantId);
        return fail('phoneTaken', undefined, existing ?? undefined);
      }
      throw err;
    }

    await writeAudit({
      user: actor,
      entity: 'Patient',
      entityId: created.id,
      action: 'PATIENT_CREATED',
      new: snapshot(created),
    });

    return ok({ id: created.id });
  });
}

export async function updatePatientAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult<PatientFormSubmit>> {
  return withAuth<PatientFormSubmit>(PATIENT_ROLES, async (actor) => {
    const id = String(formData.get('id') ?? '');
    const values = validate(patientFormSchema, readPatientForm(formData));
    const confirmed = String(formData.get('confirm') ?? '') === 'true';
    const birthDate = values.age === null ? null : birthDateFromAge(values.age);
    const tenantId = await getTenantId();

    const before = await prisma.patient.findUnique({ where: { id } });
    if (!before) return fail('unknownError');

    const duplicate = await findPatientByPhone(values.phone, tenantId);
    if (duplicate && duplicate.id !== id) return fail('phoneTaken', undefined, duplicate);

    if (!confirmed) {
      const similar = await findSimilarPatients({
        fullName: values.fullName,
        birthDate,
        excludeId: id,
      });
      if (similar.length > 0) return ok({ needsConfirm: true, similar });
    }

    const language = values.preferredLanguage ?? before.preferredLanguage;
    const idPhotoUrl = values.idPhoto ? await storeIdPhoto(values.idPhoto) : before.idPhotoUrl;

    const updated = await prisma.$transaction(async (tx) => {
      const idNo = values.idNo || before.idNo || (await allocatePatientIdNo(tx, tenantId));
      return tx.patient.update({
        where: { id },
        data: {
          fullName: values.fullName,
          phoneE164: values.phone,
          sex: values.sex,
          birthDate,
          preferredLanguage: language,
          notesNonClinical: values.notesNonClinical,
          idNo,
          idPhotoUrl,
        },
      });
    });

    if (values.idPhoto && before.idPhotoUrl && before.idPhotoUrl !== idPhotoUrl) {
      const oldKey = idPhotoKeyFromUrl(before.idPhotoUrl);
      if (oldKey) {
        await storage.remove(oldKey).catch(() => undefined);
      }
    }

    await writeAudit({
      user: actor,
      entity: 'Patient',
      entityId: id,
      action: 'PATIENT_UPDATED',
      old: snapshot(before),
      new: snapshot(updated),
    });

    return ok({ id });
  });
}

export async function setPatientTagsAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return withAuth(PATIENT_ROLES, async (actor) => {
    const id = String(formData.get('patientId') ?? '');
    const names = [
      ...new Set(
        String(formData.get('tags') ?? '')
          .split(',')
          .map((name) => name.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];

    if (names.some((name) => name.length > MAX_TAG_LENGTH)) {
      return fail('validationError', { tags: 'tooLong' });
    }
    if (names.length > MAX_TAGS_PER_PATIENT) {
      return fail('validationError', { tags: 'tooMany' });
    }

    const patient = await prisma.patient.findUnique({
      where: { id },
      include: { tags: { include: { tag: true } } },
    });
    if (!patient) return fail('unknownError');

    const before = patient.tags.map((link) => link.tag.name);
    const changed = before.length !== names.length || before.some((name) => !names.includes(name));

    if (changed) {
      const tenantId = await getTenantId();
      const tagIds: string[] = [];
      for (const name of names) {
        const tag = await prisma.tag.upsert({
          where: { tenantId_name: { tenantId, name } },
          update: {},
          create: { tenantId, name, color: tagColorFor(name) },
        });
        tagIds.push(tag.id);
      }

      await prisma.$transaction([
        prisma.patientTag.deleteMany({ where: { patientId: id } }),
        ...tagIds.map((tagId) =>
          prisma.patientTag.create({ data: { tenantId, patientId: id, tagId } }),
        ),
      ]);

      await writeAudit({
        user: actor,
        entity: 'Patient',
        entityId: id,
        action: 'PATIENT_TAGS_CHANGED',
        old: { tags: [...before].sort() },
        new: { tags: [...names].sort() },
      });
    }

    return ok();
  });
}

export async function setPatientActiveAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return withAuth(PATIENT_ROLES, async (actor) => {
    const id = String(formData.get('id') ?? '');
    const active = String(formData.get('active') ?? '') === 'true';

    const before = await prisma.patient.findUnique({
      where: { id },
      select: { active: true },
    });
    if (!before) return fail('unknownError');
    if (before.active === active) return ok();

    await prisma.patient.update({ where: { id }, data: { active } });
    await writeAudit({
      user: actor,
      entity: 'Patient',
      entityId: id,
      action: 'PATIENT_STATUS_CHANGED',
      old: { active: before.active },
      new: { active },
    });
    return ok();
  });
}

export async function setDoNotMessageAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return withAuth(PATIENT_ROLES, async (actor) => {
    const id = String(formData.get('id') ?? '');
    const stop = String(formData.get('stop') ?? '') === 'true';
    const reason = String(formData.get('reason') ?? '')
      .trim()
      .slice(0, 300);

    if (stop && !reason) return fail('validationError', { reason: 'required' });
    // Re-enabling messages after an opt-out is OWNER-only.
    if (!stop && actor.role !== 'OWNER') return fail('forbidden');

    const before = await prisma.patient.findUnique({
      where: { id },
      select: { doNotMessage: true, doNotMessageReason: true },
    });
    if (!before) return fail('unknownError');
    if (before.doNotMessage === stop && (stop ? before.doNotMessageReason === reason : true)) {
      return ok();
    }

    const doNotMessage = stop;
    await prisma.patient.update({
      where: { id },
      data: { doNotMessage, doNotMessageReason: stop ? reason : null },
    });
    if (stop) await cancelPendingForPatient(id);
    await writeAudit({
      user: actor,
      entity: 'Patient',
      entityId: id,
      action: 'PATIENT_DNM_CHANGED',
      old: { doNotMessage: before.doNotMessage, reason: before.doNotMessageReason },
      new: { doNotMessage, reason: stop ? reason : null },
    });
    return ok();
  });
}

export type ImportPreview = {
  step: 'preview';
  /** Echoed back so the confirm step re-validates the exact same file. */
  csv: string;
  missingColumns: string[];
  tooManyRows: boolean;
  rows: ImportRow[];
  validCount: number;
  errorCount: number;
};

export type ImportDone = { step: 'done'; imported: number; skipped: number };

async function existingPhoneSet(): Promise<Set<string>> {
  const rows = await prisma.patient.findMany({ select: { phoneE164: true } });
  return new Set(rows.map((row) => row.phoneE164));
}

export async function importPatientsAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult<ImportPreview | ImportDone>> {
  return withAuth<ImportPreview | ImportDone>(PATIENT_ROLES, async (actor) => {
    const step = String(formData.get('step') ?? 'preview');
    const language = await defaultLanguage();
    const existingPhones = await existingPhoneSet();

    let text: string;
    if (step === 'preview') {
      const file = formData.get('file');
      if (!(file instanceof File) || file.size === 0) return fail('noFile');
      if (file.size > MAX_IMPORT_BYTES) return fail('fileTooLarge');
      text = await file.text();
    } else {
      text = String(formData.get('csv') ?? '');
      if (text.length > MAX_IMPORT_BYTES) return fail('fileTooLarge');
      if (String(formData.get('confirm') ?? '') !== 'true') return fail('confirmationRequired');
    }

    const result = parseImport(text, { defaultLanguage: language, existingPhones });

    if (result.missingColumns.length > 0) return fail('missingColumns');
    if (result.tooManyRows) return fail('tooManyRows');

    if (step === 'preview') {
      if (result.rows.length === 0) return fail('emptyFile');
      return ok<ImportPreview>({
        step: 'preview',
        csv: text,
        missingColumns: [],
        tooManyRows: false,
        rows: result.rows,
        validCount: result.validCount,
        errorCount: result.errorCount,
      });
    }

    // Import only fully valid rows — invalid ones stay in the error report.
    const tenantId = await getTenantId();
    let imported = 0;
    for (const row of result.rows) {
      const values: ImportValues | null = row.values;
      if (!values) continue;
      try {
        const created = await prisma.patient.create({
          data: {
            tenantId,
            fullName: values.fullName,
            phoneE164: values.phoneE164,
            sex: values.sex,
            birthDate: toDate(values.birthDate),
            preferredLanguage: values.preferredLanguage,
            notesNonClinical: null,
            active: true,
            createdBy: actor.id,
          },
        });
        const tagIds: string[] = [];
        for (const name of values.tags) {
          const tag = await prisma.tag.upsert({
            where: { tenantId_name: { tenantId, name } },
            update: {},
            create: { tenantId, name, color: tagColorFor(name) },
          });
          tagIds.push(tag.id);
        }
        if (tagIds.length > 0) {
          await prisma.patientTag.createMany({
            data: tagIds.map((tagId) => ({ tenantId, patientId: created.id, tagId })),
            skipDuplicates: true,
          });
        }
        await writeAudit({
          user: actor,
          entity: 'Patient',
          entityId: created.id,
          action: 'PATIENT_CREATED',
          new: snapshot(created),
        });
        imported++;
      } catch (err) {
        if (isPrismaError(err, 'P2002')) continue; // raced into the DB → counted as skipped
        throw err;
      }
    }

    return ok<ImportDone>({
      step: 'done',
      imported,
      skipped: result.rows.length - imported,
    });
  });
}

/** Capture or upload an ID photo for an existing patient from the detail page. */
export async function capturePatientIdPhotoAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  return withAuth<{ id: string }>(PATIENT_ROLES, async (actor) => {
    const id = String(formData.get('patientId') ?? '');
    const file = formData.get('idPhoto');
    if (!(file instanceof File) || file.size === 0) return fail('noFile');

    const patient = await prisma.patient.findUnique({ where: { id } });
    if (!patient) return fail('unknownError');

    const idPhotoUrl = await storeIdPhoto(file);
    await prisma.patient.update({ where: { id }, data: { idPhotoUrl } });

    if (patient.idPhotoUrl && patient.idPhotoUrl !== idPhotoUrl) {
      const oldKey = idPhotoKeyFromUrl(patient.idPhotoUrl);
      if (oldKey) await storage.remove(oldKey).catch(() => undefined);
    }

    await writeAudit({
      user: actor,
      entity: 'Patient',
      entityId: id,
      action: 'PATIENT_ID_PHOTO_CHANGED',
      old: { idPhotoUrl: patient.idPhotoUrl },
      new: { idPhotoUrl },
    });

    return ok({ id });
  });
}
