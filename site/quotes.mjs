import { attachMarketPanel } from "./market-client.mjs";
import { marketView } from "./market-data.mjs";
import { publicJson, watchEconomy } from "./live.mjs";

if (document.querySelector("#market-quotes")) {
  attachMarketPanel(async () => marketView(await publicJson("/markets.json")), true);
}
watchEconomy();
