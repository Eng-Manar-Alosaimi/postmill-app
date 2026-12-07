import { cookies } from 'next/headers';
import { cookieName, fallbackLng } from '@postmill-ai/react/translation/i18n.config';
import { LEGAL_CONTENT, LegalDoc } from './legal.content';

/**
 * Public /privacy and /terms pages (no sign-in). Social platforms' developer
 * portals (TikTok, Meta, Google) require these URLs on the operator's own domain.
 * Arabic when the visitor's language cookie is Arabic, English otherwise.
 */
export async function LegalPage({ doc }: { doc: LegalDoc }) {
  const lang = (await cookies()).get(cookieName)?.value || fallbackLng;
  const isAr = lang === 'ar';
  const content = LEGAL_CONTENT[isAr ? 'ar' : 'en'][doc];

  return (
    <main
      dir={isAr ? 'rtl' : 'ltr'}
      className="min-h-screen bg-newBgColor text-textColor px-[20px] py-[40px]"
    >
      <article className="mx-auto max-w-[760px] flex flex-col gap-[20px]">
        <header className="flex flex-col gap-[6px]">
          <h1 className="text-[28px] font-[700]">{content.title}</h1>
          <p className="text-[13px] text-newTableText">{content.updated}</p>
        </header>
        <p className="text-[15px] leading-[1.8]">{content.intro}</p>
        {content.sections.map((s) => (
          <section key={s.heading} className="flex flex-col gap-[8px]">
            <h2 className="text-[18px] font-[600]">{s.heading}</h2>
            {s.body.map((p, i) => (
              <p key={i} className="text-[15px] leading-[1.8]">
                {p}
              </p>
            ))}
          </section>
        ))}
        <nav className="flex gap-[16px] text-[13px] pt-[12px] border-t border-newTableBorder">
          <a href="/privacy" className="text-btnPrimary hover:underline">
            {LEGAL_CONTENT[isAr ? 'ar' : 'en'].privacy.title}
          </a>
          <a href="/terms" className="text-btnPrimary hover:underline">
            {LEGAL_CONTENT[isAr ? 'ar' : 'en'].terms.title}
          </a>
        </nav>
      </article>
    </main>
  );
}
