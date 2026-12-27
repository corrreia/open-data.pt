# IMPIC · Instituto dos Mercados Públicos, do Imobiliário e da Construção

Runs Portal BASE, where public bodies register what they contract. We read its open data on dados.gov.pt, never the
portal itself.

## Source

One dataset holds every contract since 2012, a ZIP with one JSON file per year, replaced every week or two.
`publishers/impic/contracts.ts` reads it; the entities, notices and modifications go through the generic table reader.
A new year is a new resource in the same dataset: it needs a file under `feeds/`, and its year in `CONTRACT_YEARS`
(`apps/dinheiro/src/format.ts`). 2012 to 2014 are published and not read.

## Quirks

- **People.** About one contract in ten is won by a person. IMPIC writes `-` in place of their tax number but keeps
  their name, and does the same with companies from abroad, so no winner without a Portuguese organisation's number is
  served (`src/recipients.ts`). A contract only such winners share is left out whole, so the product is not every
  contract of the year.
- **Objects.** What a contract is for is free text and may name someone. It is served as `null` when it names a person
  after a role such as "utente", as with IGF's purposes; other names still get through.
- **Size.** The largest archives, 2024 on, are 64 to 77 MB and inflate to about 700 MB, read one contract at a time. What is kept of a
  year comes to between about 70 MB (2015) and 175 MB (2025), and a feed may send 192 MB: another field on every record has to fit there.
- **Ids.** A record's id is the winner's tax number, a hyphen and the contract's number, so `idPrefix=<NIF>-` reads one
  company without reading the year. There is no such shortcut by buyer.
- **Contracts won together.** One record per winner, each with the whole price. `winners` says how many there are.
- **Price.** `precoContratual`, agreed at signing. `PrecoTotalEfetivo`, what was paid, is zero until a contract is
  closed, so it is not served.
- **Legal basis and regime.** Served as the buyer wrote them, less "Código dos Contratos Públicos", which nearly all repeat.
  Buyers get them wrong: some contracts of late 2026 still name the law as it was before October.
- **Bidders.** How many are listed; `null` when the list is empty, which is most contracts before 2021. Their names are not
  served, because some are people.
- **Several buyers.** Only the first is named; `buyers` says how many there are.
