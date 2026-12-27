import "@fontsource-variable/archivo/wdth.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AboutPage, CountryPage, GrantorPage, HomePage, LostPage, RecipientPage, SearchPage, ThemePage } from "./pages.tsx";
import { LANGUAGE } from "./language.ts";
import { t } from "./messages.ts";
import { isTheme } from "./theme.ts";
import { SignalsPage } from "./signals-page.tsx";
import { Link, useOtherAddress, usePath } from "./router.tsx";

function Page() {
  const path = usePath();
  const [, page, nif] = /^\/(recebe|da)\/(\d{9,10})\/?$/.exec(path) ?? [];
  if (page === "recebe" && nif) return <RecipientPage key={nif} nif={nif} />;
  if (page === "da" && nif) return <GrantorPage key={nif} nif={nif} />;
  const [, council, theme] = /^\/camara\/(\d{9})\/([a-z]+)\/?$/.exec(path) ?? [];
  if (council && isTheme(theme)) return <ThemePage key={path} nif={council} theme={theme} />;
  const [, looked] = /^\/invulgar\/(\d{9})\/?$/.exec(path) ?? [];
  if (looked) return <SignalsPage key={looked} nif={looked} />;
  if (/^\/procurar\/?$/.test(path)) return <SearchPage />;
  if (/^\/pais\/?$/.test(path)) return <CountryPage />;
  if (/^\/sobre\/?$/.test(path)) return <AboutPage />;
  return /^\/(index\.html|en(\.html)?\/?)?$/.test(path) ? <HomePage /> : <LostPage />;
}

/** A plain link: the other language is another address, and nobody is sent there without asking. */
function OtherLanguage() {
  const language = LANGUAGE === "en" ? "pt" : "en";
  return (
    <a href={useOtherAddress()} lang={language} hrefLang={language}>
      {t.otherLanguage}
    </a>
  );
}

function Site() {
  return (
    <>
      <a href="#conteudo" className="skip">
        {t.skip}
      </a>
      <header className="masthead">
        <Link href="/" className="brand">
          {t.site}
        </Link>
        <nav aria-label={t.menu}>
          <Link href="/procurar">{t.searchLink}</Link>
          <Link href="/sobre" className="about">
            {t.aboutLink}
          </Link>
          <OtherLanguage />
        </nav>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <Page />
      </main>
      <footer>
        <p>{t.footer}</p>
        <p>
          <Link href="/sobre">{t.about.title}</Link>
        </p>
      </footer>
    </>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("the page has nowhere to put the site");
createRoot(root).render(
  <StrictMode>
    <Site />
  </StrictMode>,
);
