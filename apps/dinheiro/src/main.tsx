import "@fontsource-variable/archivo/wdth.css";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AboutPage, CountryPage, GrantorPage, HomePage, RecipientPage, SearchPage } from "./pages.tsx";
import { Link, usePath } from "./router.tsx";

function Page() {
  const path = usePath();
  const [, page, nif] = /^\/(recebe|da)\/(\d{9,10})\/?$/.exec(path) ?? [];
  if (page === "recebe" && nif) return <RecipientPage key={nif} nif={nif} />;
  if (page === "da" && nif) return <GrantorPage key={nif} nif={nif} />;
  if (/^\/procurar\/?$/.test(path)) return <SearchPage />;
  if (/^\/pais\/?$/.test(path)) return <CountryPage />;
  return /^\/sobre\/?$/.test(path) ? <AboutPage /> : <HomePage />;
}

function Site() {
  return (
    <>
      <a href="#conteudo" className="skip">
        Saltar para o conteúdo
      </a>
      <header className="masthead">
        <Link href="/" className="brand">
          Siga o dinheiro
        </Link>
        <nav aria-label="Principal">
          <Link href="/procurar">Procurar</Link>
          <Link href="/sobre">Sobre</Link>
        </nav>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <Page />
      </main>
      <footer>
        <p>
          Listas da Inspeção-Geral de Finanças e do IMPIC, servidas por <a href="https://open-data.pt/pt/">open-data.pt</a>. Projeto independente, sem ligação ao Estado.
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
