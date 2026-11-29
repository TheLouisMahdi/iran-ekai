import { connect } from "node:tls";

const hosts = ["amar.org.ir", "www.amar.org.ir"];
const chain = process.env.NODE_EXTRA_CA_CERTS ? "system_plus_verified_certum_intermediate" : "system";

await Promise.all(hosts.map(host => new Promise(resolve => {
  const socket = connect({ host, port: 443, servername: host, rejectUnauthorized: true });
  let verified = false;
  let result = "connection_closed";
  socket.once("secureConnect", () => {
    verified = socket.authorized;
    result = socket.getProtocol();
    socket.destroy();
  });
  socket.once("error", error => {
    result = /^[A-Z][A-Z0-9_]{1,63}$/.test(error.code ?? "") ? error.code : "connection_failed";
  });
  socket.setTimeout(10_000, () => {
    result = "connection_timeout";
    socket.destroy();
  });
  socket.once("close", () => {
    console.log(JSON.stringify({ host, chain, verified, result }));
    resolve();
  });
})));
