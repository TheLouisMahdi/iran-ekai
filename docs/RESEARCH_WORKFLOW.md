# Economic research discovery and retrieval

SYS-01 polls an approved academic metadata route. SYS-02 stores and retrieves that metadata and the project's curated temporal events. The watch command runs once and can be invoked by an authorized scheduler. Discovery candidates remain separate from domestic primary observations under D-019 and from reviewed research findings.

## Run locally

Use the installed project and the same SQLite path used for `memory import-events` to include its curated evidence.

```powershell
python -m iran_ekai.research_index watch --db ./economic-memory.sqlite --topic inflation-en
python -m iran_ekai.research_index search --db ./economic-memory.sqlite --query 'تورم'
python -m iran_ekai.research_index search --db ./economic-memory.sqlite --query 'sanctions' --as-of '2026-11-29T10:30:00Z'
```

Watch supports `inflation-en`, `inflation-fa`, `currency-en` and `currency-fa`. Each run attempts one anonymous HTTPS GET to the exact Crossref Works API route. It requests up to 12 records and the DOI, title and publication date fields. A work must name Iran in its title to pass the geographic screen. Relative relevance still requires review. No external query is built from search terms typed by a visitor.

The transport refuses redirects, caps the response at 200 KB and uses an eight-second socket timeout. The SQLite reservation limits each database to one request per minute and each topic to one request every six hours, including failed attempts. An interrupted request remains a reservation until the next eligible poll. The 2,000-revision cap protects the bounded local index. Operate one collector database per deployment and reuse it across ticks. The publisher's documented public-list allowance is one request per second. [Crossref's API limit notice](https://community.crossref.org/t/refining-rest-api-limits-for-improved-stability-and-reliability/16137)

The read-only search normalizes Arabic and Persian spelling variants, digits and diacritics, then ranks token matches using a small bilingual vocabulary. It exposes linked citations and contradictory evidence for curated events. Results use the observed evidence cutoff. An article's publisher year does not grant historical availability before receipt. DOI repeats are merged. Changed metadata for the same DOI creates a new version. Distinct DOIs can still refer to related versions and require review for independence.

Link the resolver only as a citation. Treat titles, snippets and event statements as untrusted plain text when rendering or passing them to an analysis component. Research results have no command or tool authority. Review relevance, publication and retraction status, authorship, conflicting findings and study design before using a candidate in an economic claim. A matching title is not evidence of a causal mechanism.

## Measured on Windows

| Check | Result |
|---|---|
| Live English inflation lane at 2026-11-29 14:15:44 Tehran time | 12 accepted, 12 inserted, zero excluded. SHA-256 `5aa45d361ebd46b8c8b1407fbc1f76c8e5fa5a0a781c366aafbef93ba12a09b8`. Persian query `تورم` retrieved an English-title discovery candidate and its DOI through the local index. |
| Live Persian inflation lane at 2026-11-29 14:16:51 Tehran time | Seven accepted and inserted, five excluded. A preceding call within the minute returned `deferred` without requesting the publisher. SHA-256 `f1f307c69c2abbc9535d073a225a9b93028177e123bf2360bb3638c799db9c91`. |
| Local regressions | Six tests passed. They cover fixed acquisition scope, data-only handling, revision cutoffs, duplicate detection, failed-poll budgeting, offline search and curated citations. |

The English and Persian currency lanes use the tested query mechanism and were not included in the live check. The scope of this component is bibliographic monitoring and curated retrieval. Production cadence, independent hosted access, domestic news and social coverage, semantic retrieval, full-text research, automated rumor assessment and verified contradiction analysis remain open. An incremental API index uses observed receipt clocks and provides no pre-capture research vintage.

## Source and reuse

Collected from Crossref's public Works REST API on 2026-11-29. The versioned route is `/v1/works`. Crossref describes bibliographic fields as factual metadata freely reusable, and flags potential copyright for abstracts. This connector selects limited bibliographic fields and keeps a digest of the publisher response, without storing the raw payload or retrieving abstracts or full text. The ledger keeps the topic, source route, capture clock and import status. [API reference](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) · [Metadata terms](https://www.crossref.org/documentation/retrieve-metadata/)
