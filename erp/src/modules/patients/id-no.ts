import { Prisma } from '@prisma/client';

const PATIENT_ID_NO_RE = /^[A-Z]{3}[0-9]{4}$/;

type IdNoTx = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;

export function isPatientIdNo(value: string): boolean {
  return PATIENT_ID_NO_RE.test(value);
}

export function nextPatientIdNo(max: string | null): string {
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

export async function allocatePatientIdNo(
  tx: IdNoTx,
  tenantId: string,
): Promise<string> {
  // Serialize per-tenant so two concurrent creates don't get the same ID.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${tenantId}:patient_idno`}))`;
  const rows = await tx.$queryRaw<Array<{ idNo: string }>>`
    SELECT "idNo" FROM "Patient"
    WHERE "tenantId" = ${tenantId} AND "idNo" ~ '^[A-Z]{3}[0-9]{4}$'
    ORDER BY "idNo" DESC
    LIMIT 1
  `;
  return nextPatientIdNo(rows[0]?.idNo ?? null);
}
