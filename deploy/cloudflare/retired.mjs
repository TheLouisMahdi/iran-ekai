// Preserve the existing SQLite class identities and all stored records.
// No production entry point can call the historical owner routes or read storage.
const gone = () => new Response("Gone", {status:410, headers:{"Cache-Control":"no-store"}});
class RetainedArchive { fetch() {return gone();} }
export class OfficialCpiArchive extends RetainedArchive {}
export class MarketQuoteArchive extends RetainedArchive {}
export class IntelligenceArchive extends RetainedArchive {}
export default { fetch:gone };
