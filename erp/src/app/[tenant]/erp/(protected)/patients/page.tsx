import { TenantLink as Link } from '@/components/tenant-navigation';
import { getTranslations } from 'next-intl/server';
import { requirePageRole } from '@/lib/require-role';
import ExportLinks from '@/components/ExportLinks';
import {
  listPatients,
  sortFrom,
  dirFrom,
  PATIENTS_PAGE_SIZE,
  PATIENT_ROLES,
  type PatientListFilters,
  type PatientSort,
  type SortDir,
  ageInYears,
} from '@/modules/patients';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type SearchParams = Promise<{
  q?: string;
  idNo?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: string;
  sort?: string;
  dir?: string;
  page?: string;
}>;

function buildQuery(filters: PatientListFilters, patch: Partial<PatientListFilters> = {}): string {
  const merged = { ...filters, ...patch };
  const params = new URLSearchParams();
  if (merged.q) params.set('q', merged.q);
  if (merged.idNo) params.set('idNo', merged.idNo);
  if (merged.dateFrom) params.set('dateFrom', merged.dateFrom);
  if (merged.dateTo) params.set('dateTo', merged.dateTo);
  if (merged.status) params.set('status', merged.status);
  if (merged.sort && merged.sort !== 'fullName') params.set('sort', merged.sort);
  if (merged.dir && merged.dir !== 'asc') params.set('dir', merged.dir);
  if (merged.page && merged.page > 1) params.set('page', String(merged.page));
  const query = params.toString();
  return query ? `?${query}` : '';
}

export default async function PatientsPage({ searchParams }: { searchParams: SearchParams }) {
  await requirePageRole(PATIENT_ROLES);
  const sp = await searchParams;
  const t = await getTranslations('patients');
  const tc = await getTranslations('common');

  const q = sp.q?.slice(0, 100) ?? '';
  const idNo = sp.idNo?.slice(0, 32) ?? '';
  const dateFromRaw = sp.dateFrom?.slice(0, 10) ?? '';
  const dateFrom = DATE_RE.test(dateFromRaw) ? dateFromRaw : '';
  const dateToRaw = sp.dateTo?.slice(0, 10) ?? '';
  const dateTo = DATE_RE.test(dateToRaw) ? dateToRaw : '';
  const status = sp.status === 'true' || sp.status === 'false' ? sp.status : '';
  const sort = sortFrom(sp.sort);
  const dir = dirFrom(sp.dir);
  const page = Number(sp.page) || 1;

  const filters: PatientListFilters = { q, idNo, dateFrom, dateTo, status, sort, dir, page };
  const result = await listPatients(filters);
  const { rows, total, page: currentPage, pageCount } = result;

  const sortLink = (key: PatientSort, label: string) => {
    const nextDir: SortDir = sort === key && dir === 'asc' ? 'desc' : 'asc';
    return (
      <Link
        href={`/patients${buildQuery(filters, { sort: key, dir: nextDir, page: 1 })}`}
        className="hover:text-slate-900"
      >
        {label}
        {sort === key ? <span aria-hidden="true">{dir === 'asc' ? ' ↑' : ' ↓'}</span> : null}
      </Link>
    );
  };

  const sexLabel = (sex: string | null): string => {
    if (sex === 'MALE') return t('sexMale');
    if (sex === 'FEMALE') return t('sexFemale');
    if (sex === 'OTHER') return t('sexOther');
    return '—';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-slate-900">{t('title')}</h1>
        <div className="flex items-center gap-2">
          <Link href="/patients/import" className="btn-secondary">
            {t('importCsv')}
          </Link>
          <Link href="/patients/new" className="btn-primary">
            {t('newPatient')}
          </Link>
        </div>
      </div>

      <form method="get" className="card grid grid-cols-1 sm:grid-cols-4 gap-2 p-3">
        <div>
          <label className="label text-xs" htmlFor="q">
            {tc('search')}
          </label>
          <input
            className="input-field text-sm"
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            placeholder={t('searchPlaceholder')}
          />
        </div>
        <div>
          <label className="label text-xs" htmlFor="idNo">
            {t('idNo')}
          </label>
          <input
            className="input-field text-sm"
            id="idNo"
            name="idNo"
            type="search"
            defaultValue={idNo}
            placeholder={t('idNoHint')}
          />
        </div>
        <div>
          <label className="label text-xs" htmlFor="dateFrom">
            {t('dateFrom')}
          </label>
          <input
            className="input-field text-sm"
            id="dateFrom"
            name="dateFrom"
            type="date"
            defaultValue={dateFrom}
          />
        </div>
        <div>
          <label className="label text-xs" htmlFor="dateTo">
            {t('dateTo')}
          </label>
          <input
            className="input-field text-sm"
            id="dateTo"
            name="dateTo"
            type="date"
            defaultValue={dateTo}
          />
        </div>
        <div>
          <label className="label text-xs" htmlFor="status">
            {t('statusFilter')}
          </label>
          <select className="input-field text-sm" id="status" name="status" defaultValue={status}>
            <option value="">{tc('all')}</option>
            <option value="true">{tc('active')}</option>
            <option value="false">{tc('inactive')}</option>
          </select>
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn-secondary text-sm px-3 py-1.5">
            {tc('filter')}
          </button>
          <Link href="/patients" className="ml-2 pb-1 text-xs text-slate-500 hover:text-slate-800">
            {tc('clear')}
          </Link>
          <ExportLinks base="/api/patients/export" query={buildQuery(filters, { page: 1 })} />
        </div>
      </form>

      {/* Phones: a stacked card per patient instead of a horizontally scrolling table. */}
      <div className="space-y-2 md:hidden">
        {rows.length === 0 ? (
          <p className="card px-4 py-10 text-center text-sm text-slate-500">
            {q || dateFrom || dateTo || status ? tc('noResults') : tc('empty')}
          </p>
        ) : (
          rows.map((row) => (
            <div key={row.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <Link
                  href={`/patients/${row.id}`}
                  prefetch={false}
                  className="min-w-0 font-semibold text-slate-900 hover:underline"
                >
                  {row.fullName}
                </Link>
                <span
                  className={
                    'inline-flex shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ' +
                    (row.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')
                  }
                >
                  {row.active ? tc('active') : tc('inactive')}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <div>
                  <dt className="text-xs text-slate-400">{t('idNo')}</dt>
                  <dd className="text-slate-700">{row.idNo ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">
                    {t('sex')} · {t('age')}
                  </dt>
                  <dd className="text-slate-700">
                    {sexLabel(row.sex)}
                    {row.birthDate ? ` · ${ageInYears(row.birthDate)}` : ''}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <a href={`tel:${row.phoneE164}`} className="font-medium text-secondary">
                  {row.phoneE164}
                </a>
                <span className="text-xs text-slate-400">
                  {row.createdAt.toISOString().slice(0, 10)}
                </span>
              </div>
              {row.doNotMessage ? (
                <span className="mt-2 inline-flex rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                  {t('dnmYes')}
                </span>
              ) : null}
            </div>
          ))
        )}
      </div>

      <div className="card hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">{sortLink('fullName', t('fullName'))}</th>
              <th className="px-4 py-3 font-medium">{t('idNo')}</th>
              <th className="px-4 py-3 font-medium">{t('phone')}</th>
              <th className="px-4 py-3 font-medium">{t('sex')}</th>
              <th className="px-4 py-3 font-medium">{sortLink('birthDate', t('age'))}</th>
              <th className="px-4 py-3 font-medium">{tc('status')}</th>
              <th className="px-4 py-3 font-medium">{sortLink('createdAt', t('createdCol'))}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  {q || dateFrom || dateTo || status ? tc('noResults') : tc('empty')}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/patients/${row.id}`}
                      prefetch={false}
                      className="font-medium text-slate-900 hover:underline"
                    >
                      {row.fullName}
                    </Link>
                    {row.doNotMessage ? (
                      <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700">
                        {t('dnmYes')}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.idNo ?? '—'}</td>
                  <td className="px-4 py-3 text-slate-600">
                    <a href={`tel:${row.phoneE164}`} className="hover:text-slate-900">
                      {row.phoneE164}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{sexLabel(row.sex)}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {row.birthDate ? ageInYears(row.birthDate) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        'inline-flex rounded-full px-2 py-0.5 text-xs font-medium ' +
                        (row.active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500')
                      }
                    >
                      {row.active ? tc('active') : tc('inactive')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {row.createdAt.toISOString().slice(0, 10)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <span>
          {tc('showing', {
            from: total === 0 ? 0 : (currentPage - 1) * PATIENTS_PAGE_SIZE + 1,
            to: Math.min(currentPage * PATIENTS_PAGE_SIZE, total),
            total,
          })}
        </span>
        <div className="flex items-center gap-2">
          {currentPage > 1 ? (
            <Link
              href={`/patients${buildQuery(filters, { page: currentPage - 1 })}`}
              className="btn-secondary"
            >
              {tc('previous')}
            </Link>
          ) : (
            <span className="btn-secondary cursor-not-allowed opacity-50">{tc('previous')}</span>
          )}
          {currentPage < pageCount ? (
            <Link
              href={`/patients${buildQuery(filters, { page: currentPage + 1 })}`}
              className="btn-secondary"
            >
              {tc('next')}
            </Link>
          ) : (
            <span className="btn-secondary cursor-not-allowed opacity-50">{tc('next')}</span>
          )}
        </div>
      </div>
    </div>
  );
}
