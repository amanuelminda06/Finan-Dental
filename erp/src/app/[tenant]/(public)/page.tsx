import type { Metadata } from 'next';
import TenantImage from '@/components/TenantImage';
import { TenantLink as Link } from '@/components/tenant-navigation';
import { telLink } from '@/lib/phone';
import { tenantHref } from '@/lib/tenant-path';
import { getRequestTenant } from '@/lib/tenant-request';
import { getLocale, getTranslations } from 'next-intl/server';
import { getPublicDoctorStatus } from '@/modules/hr';
import {
  getClinicProfile,
  getPublicFeedbackTestimonials,
  getPublicServices,
  getSiteContent,
  isAnnouncementItem,
  isTestimonial,
  pageMetadata,
  parseItems,
  pick,
  type AnnouncementItem,
  type WorkingHours,
} from '@/modules/public-site';
import { publicServiceImageUrl, workingHoursLines } from '@/modules/public-site/format';
import { getTenantBrand } from '@/modules/tenant-brand/queries';
import Reveal from '@/components/Reveal';
import SiteLogo from '@/components/SiteLogo';
import DoctorAvatar from '@/modules/public-site/components/DoctorAvatar';
import DoctorStatusBadge from '@/modules/public-site/components/DoctorStatusBadge';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('site');
  const [{ slug }, brand] = await Promise.all([getRequestTenant(), getTenantBrand()]);
  return pageMetadata({
    tenant: slug,
    clinicName: brand.clinicName,
    title: t('meta.homeTitle', { clinic: brand.clinicName }),
    description: t('meta.homeDescription', { clinic: brand.clinicName }),
    path: '/',
    isHome: true,
  });
}

type DisplayTestimonial = { name: string; text: string; rating?: number | null };

export default async function HomePage() {
  const t = await getTranslations('site');
  const locale = await getLocale();
  const [content, services, profile, doctors, approvedFeedback, tenantBrand, tenant] =
    await Promise.all([
      getSiteContent(),
      getPublicServices(),
      getClinicProfile(),
      getPublicDoctorStatus(),
      getPublicFeedbackTestimonials(),
      getTenantBrand(),
      getRequestTenant(),
    ]);

  const heroUrl = '/hero-tenants.png';
  // The emblem is intentionally large on desktop; scale it down on phones so
  // the promise, headline and CTAs stay above the fold.
  const heroLogo =
    tenant.slug === 'zemadental'
      ? { height: 288, heightClassName: 'h-32 w-32 sm:h-40 sm:w-40' }
      : { height: 96, heightClassName: 'h-20 w-20 sm:h-24 sm:w-24' };
  const phonePrimary = tenantBrand.phones[0] ?? null;
  const phonePrimaryHref = telLink(phonePrimary);
  const featured = services.slice(0, 6);
  const onDuty = doctors.filter((doctor) => doctor.status === 'ON_DUTY_NOW');
  const shownDoctors = (onDuty.length ? onDuty : doctors).slice(0, 4);
  // Approved feedback first (the CMS "show on website" checkbox), then the
  // hand-written testimonials from the Website content editor — three cards max.
  const manualTestimonials = parseItems(pick(locale, content.testimonials_items), isTestimonial);
  const testimonials: DisplayTestimonial[] = [
    ...approvedFeedback.map((item) => ({
      name: item.name,
      text: item.text,
      rating: item.rating,
    })),
    ...manualTestimonials,
  ].slice(0, 3);
  const announcements = parseItems<AnnouncementItem>(
    pick(locale, content.announcements_items),
    isAnnouncementItem,
  );
  const address = tenantBrand.address;
  const ts = await getTranslations('settings');
  const DAY_KEYS: Record<keyof WorkingHours, string> = {
    mon: 'dayMon',
    tue: 'dayTue',
    wed: 'dayWed',
    thu: 'dayThu',
    fri: 'dayFri',
    sat: 'daySat',
    sun: 'daySun',
  };
  const hoursLines = workingHoursLines(
    profile.workingHours,
    (day) => ts(DAY_KEYS[day] as never),
    ts('closed'),
  );

  return (
    <>
      <section className="relative overflow-hidden bg-white -mt-16">
        {heroUrl ? (
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `url(${heroUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(3px)',
              transform: 'scale(1.05)',
            }}
            aria-hidden="true"
          />
        ) : null}
        <div
          className="absolute inset-0 bg-gradient-to-r from-white via-white/80 to-white/20"
          aria-hidden="true"
        />
        <div className="absolute inset-0 bg-brand-900/10" aria-hidden="true" />
        <div className="relative mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24 lg:py-32">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-4">
              <SiteLogo
                {...heroLogo}
                priority
                src={tenantBrand.logoUrl}
                alt={tenantBrand.clinicName}
                label={tenantBrand.shortName}
              />
            </div>
            <p className="mt-5 max-w-[17rem] text-left text-xs font-medium leading-snug text-balance text-secondary sm:max-w-none sm:text-sm">
              {pick(locale, content.hero_promise)}
            </p>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              {pick(locale, content.hero_title)}
            </h1>
            <p className="mt-4 max-w-xl text-base text-slate-600 sm:mt-5 sm:text-lg">
              {pick(locale, content.hero_subtitle)}
            </p>
            <div className="mt-7 flex flex-wrap gap-3 sm:mt-8">
              <Link
                href="/book"
                className="rounded-xl bg-brand-500 px-6 py-3 text-base font-semibold text-brand-primary-contrast shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                {t('bookAppointment')}
              </Link>
              {phonePrimaryHref ? (
                <a
                  href={phonePrimaryHref}
                  className="rounded-xl border border-secondary/40 px-6 py-3 text-base font-semibold text-secondary transition-colors hover:bg-secondary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                >
                  {t('callNow')}
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-brand-100 bg-white">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
          <div className="accent-line mb-4" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-900">{t('home.whyTitle')}</h2>
          <Reveal delay={100}>
            <ul className="mt-6 grid gap-6 md:grid-cols-3">
              {(
                [
                  ['home.why1Title', 'home.why1Text'],
                  ['home.why2Title', 'home.why2Text'],
                  ['home.why3Title', 'home.why3Text'],
                ] as const
              ).map(([titleKey, textKey]) => (
                <li key={titleKey} className="flex gap-4">
                  <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-secondary">
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
                      <path
                        d="M5 10.5 8.5 14 15 6.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="font-medium text-slate-900">{t(titleKey)}</p>
                    <p className="text-sm text-slate-600">{t(textKey)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
        <div className="accent-line mb-4" aria-hidden="true" />
        <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('home.servicesTitle')}</h2>
        <p className="mt-2 max-w-2xl text-slate-600">{t('home.servicesIntro')}</p>
        {featured.length ? (
          <Reveal delay={40}>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5">
              {featured.map((service) => {
                const name = locale === 'am' ? (service.nameAm ?? service.nameEn) : service.nameEn;
                const description =
                  locale === 'am'
                    ? (service.descriptionAm ?? service.descriptionEn ?? '')
                    : (service.descriptionEn ?? service.descriptionAm ?? '');
                const imageSrc = publicServiceImageUrl(service.id, service.imageUrl);
                return (
                  <article key={service.id} className="card card-hover overflow-hidden">
                    <div className="relative aspect-[3/2] w-full bg-slate-100">
                      {imageSrc ? (
                        <TenantImage
                          src={imageSrc}
                          alt={name}
                          fill
                          sizes="(min-width: 1024px) 33vw, 50vw"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="p-4 sm:p-6">
                      <h3 className="text-base font-semibold text-slate-900 sm:text-lg">{name}</h3>
                      <p className="mt-2 text-sm text-slate-600 line-clamp-3">{description}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </Reveal>
        ) : (
          <p className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 text-slate-600">
            {t('services.empty')}
          </p>
        )}
        <div className="mt-8">
          <Link href="/services" className="font-semibold text-secondary hover:text-secondary-800">
            {t('home.viewAllServices')} →
          </Link>
        </div>
      </section>

      <section className="bg-slate-50">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="accent-line mb-4" aria-hidden="true" />
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {t('home.doctorsTitle')}
          </h2>
          <p className="mt-2 text-slate-600">{t('home.doctorsIntro')}</p>
          {shownDoctors.length ? (
            <Reveal delay={40}>
              <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-5 md:grid-cols-4">
                {shownDoctors.map((doctor) => (
                  <div key={doctor.id} className="card card-hover p-2 text-center sm:p-6">
                    <div className="flex justify-center">
                      <DoctorAvatar
                        doctorId={doctor.id}
                        name={doctor.name}
                        photoUrl={doctor.photoUrl}
                        alt={t('doctors.photoAlt', { name: doctor.name })}
                        size={72}
                      />
                    </div>
                    <h3 className="mt-3 text-sm font-semibold break-words text-slate-900 sm:mt-4 sm:text-base">
                      {doctor.name}
                    </h3>
                    {doctor.specialty ? (
                      <p className="text-[11px] break-words text-slate-500 sm:text-sm">
                        {doctor.specialty}
                      </p>
                    ) : null}
                    <div className="mt-2 flex justify-center sm:mt-3">
                      <DoctorStatusBadge
                        status={doctor.status}
                        nextShiftStartsAt={doctor.nextShiftStartsAt}
                        timeZone={profile.timezone}
                        className="max-w-full text-center leading-tight"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          ) : (
            <p className="mt-6 text-slate-600">{t('doctors.empty')}</p>
          )}
          <div className="mt-8">
            <Link href="/doctors" className="font-semibold text-secondary hover:text-secondary-800">
              {t('home.viewAllDoctors')} →
            </Link>
          </div>
        </div>
      </section>

      {announcements.length ? (
        <section id="announcements" className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="accent-line mb-4" aria-hidden="true" />
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {t('home.announcementsTitle')}
          </h2>
          <Reveal delay={40}>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {announcements.map((item, index) => (
                <article key={index} className="card card-hover p-6">
                  <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600">{item.message}</p>
                </article>
              ))}
            </div>
          </Reveal>
        </section>
      ) : null}

      <section className="bg-slate-50">
        <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="accent-line mb-4" aria-hidden="true" />
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{t('meta.aboutTitle')}</h2>
          <p className="mt-2 max-w-2xl text-slate-600">
            {t('meta.aboutDescription', { clinic: tenantBrand.clinicName })}
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            <Reveal delay={40} className="card card-hover p-6">
              <h3 className="text-lg font-semibold text-slate-900">{t('home.why1Title')}</h3>
              <p className="mt-2 text-sm text-slate-600">{t('home.why1Text')}</p>
            </Reveal>
            <Reveal delay={100} className="card card-hover p-6">
              <h3 className="text-lg font-semibold text-slate-900">{t('home.why2Title')}</h3>
              <p className="mt-2 text-sm text-slate-600">{t('home.why2Text')}</p>
            </Reveal>
            <Reveal delay={160} className="card card-hover p-6">
              <h3 className="text-lg font-semibold text-slate-900">{t('home.why3Title')}</h3>
              <p className="mt-2 text-sm text-slate-600">{t('home.why3Text')}</p>
            </Reveal>
          </div>
        </div>
      </section>

      {testimonials.length ? (
        <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6">
          <div className="accent-line mb-4" aria-hidden="true" />
          <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">
            {t('home.testimonialsTitle')}
          </h2>
          <p className="mt-2 text-slate-600">{t('home.testimonialsIntro')}</p>
          <Reveal delay={40}>
            <div className="mt-8 grid gap-5 sm:grid-cols-3">
              {testimonials.map((item, index) => (
                <blockquote key={index} className="card card-hover p-6 text-slate-700">
                  {item.rating ? (
                    <span
                      role="img"
                      aria-label={t('home.ratingAria', { rating: item.rating, max: 5 })}
                      className="mb-2 block text-sm"
                    >
                      <span aria-hidden="true" className="text-amber-500">
                        {'★'.repeat(item.rating)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        {'★'.repeat(5 - item.rating)}
                      </span>
                    </span>
                  ) : null}
                  <p className="text-sm">“{item.text}”</p>
                  <footer className="mt-4 text-sm font-semibold text-slate-900">{item.name}</footer>
                </blockquote>
              ))}
            </div>
          </Reveal>
          {approvedFeedback.length ? null : (
            <p className="mt-4 text-xs text-slate-400">{t('home.testimonialsPlaceholder')}</p>
          )}
        </section>
      ) : null}

      <section className="bg-brand-500 text-brand-primary-contrast">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 md:grid-cols-2 md:items-center">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">{t('home.ctaTitle')}</h2>
            <p className="mt-3 max-w-lg text-brand-50">{t('home.ctaText')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/book"
                className="rounded-xl bg-white px-6 py-3 text-base font-semibold text-brand-800 transition-colors hover:bg-brand-50"
              >
                {t('bookAppointment')}
              </Link>
              {phonePrimaryHref ? (
                <a
                  href={phonePrimaryHref}
                  className="rounded-xl border border-brand-primary-contrast/30 px-6 py-3 text-base font-semibold text-brand-primary-contrast transition-colors hover:bg-brand-600/20"
                >
                  {phonePrimary}
                </a>
              ) : null}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-6 ring-1 ring-brand-200">
            <h3 className="text-lg font-semibold text-black">{t('home.locationTitle')}</h3>
            {address ? <p className="mt-2 text-black">{address}</p> : null}
            <h3 className="mt-5 text-lg font-semibold text-black">{t('home.hoursTitle')}</h3>
            <dl className="mt-2 space-y-1 text-sm text-black">
              {hoursLines.map((line) => (
                <div key={line.day} className="flex justify-between">
                  <dt className="text-black/80">{line.day}</dt>
                  <dd className="font-medium text-black">{line.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>
    </>
  );
}
