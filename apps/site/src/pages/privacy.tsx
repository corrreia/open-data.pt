import { LayerCard } from "@cloudflare/kumo";
import type { ReactNode } from "react";
import { PageHead, SectionHead } from "../components/common";
import { CONTACT_EMAIL } from "../lib/project";
import { PRIVACY } from "../text/privacy";

const LINK = "font-medium text-kumo-link hover:underline";

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <LayerCard>
      <LayerCard.Primary>
        <h3 className="font-display text-lg leading-tight text-kumo-strong">{title}</h3>
        <div className="mt-2 text-sm leading-relaxed text-kumo-subtle">{children}</div>
      </LayerCard.Primary>
    </LayerCard>
  );
}

function Privacy() {
  return (
    <>
      <PageHead eyebrow={PRIVACY.eyebrow} title={PRIVACY.title}>
        {PRIVACY.intro}
      </PageHead>

      {PRIVACY.sections.map((section, index) => (
        <section key={section.id}>
          <SectionHead eyebrow={section.eyebrow} title={section.title} id={section.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            {section.rules.map((rule) => (
              <Card key={rule.title} title={rule.title}>
                {rule.body}
              </Card>
            ))}
            {index === PRIVACY.sections.length - 1 && (
              <Card title={PRIVACY.rightsTitle}>
                {PRIVACY.rights(
                  <a className={LINK} href={`mailto:${CONTACT_EMAIL}`}>
                    {CONTACT_EMAIL}
                  </a>,
                  (text) => (
                    <a className={LINK} href="https://www.cnpd.pt">
                      {text}
                    </a>
                  ),
                )}
              </Card>
            )}
          </div>
        </section>
      ))}
    </>
  );
}

export default Privacy;
