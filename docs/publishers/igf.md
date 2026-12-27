# IGF · Inspeção-Geral de Finanças

The State's financial inspectorate. Lei n.º 64/2013 makes public bodies report what they give to private ones,
and IGF publishes each year's reports as one list. We read the lists of subsidies, from 2020 on.

## Source

One dataset a year on dados.gov.pt, each with an OpenDocument sheet of subsidies and one of donated property, which
we do not read. The `udata` library downloads it; `publishers/igf/ods.ts` and `subsidies.ts` read it. A new year is a
new dataset, published between February and April: it needs a file under `feeds/`.

## Quirks

- **People.** Between a third and a half of the lines name a person and their tax number. Only organisations leave the
  Gatekeeper: `src/recipients.ts` says how a tax number tells them apart, and what is done with the ones that do not.
  Foreign recipients (`E-…`) may be either, so none is served.
- **Purposes.** The purpose is free text and may name someone. It is served as `null` when it names a person after a role
  such as "utente", "aluno" or "atleta"; a name with no such word before it still gets through.
- **Size.** An archive of 13 to 29 MB inflates to between 300 and 730 MB of XML, read a row at a time.
- **Guarantees.** Fundo de Contragarantia Mútuo (504441434) reports the guarantees it gives on loans, 65,000 lines of
  them in 2020, many identical and all dated 1998. They are served as published; do not add them to money given.
- **Ids.** A record's id is the recipient's tax number, a hyphen and a digest of the line, so `idPrefix=<NIF>-` reads one
  organisation without reading the list.
- **Repeated lines.** Other bodies repeat lines too. Nothing says whether they are errors, so each is kept.
- **Dates.** 2021's are text (`06/12/2021`); the other years' are date cells. A decision may be years older than the list.
- **Gaps.** IGF leaves out money between public bodies, says most of the Azores' government does not report, and does
  not answer for what a body got wrong. Torres Vedras, for one, is missing from 2020.
- **No validators.** dados.gov.pt sends neither an ETag nor a date with these files, so each monthly read downloads them.
