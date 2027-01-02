// Which pages SOLify must leave alone, and where a bare "$" doesn't mean US dollars.
// Everything here is decided locally from the address and the page's own markup.
(() => {
  const protectedDomains = [
    // Banks and credit unions
    'chase.com', 'bankofamerica.com', 'wellsfargo.com', 'citi.com', 'citibank.com', 'capitalone.com',
    'usbank.com', 'pnc.com', 'truist.com', 'td.com', 'tdbank.com', 'ally.com', 'discover.com',
    'americanexpress.com', 'usaa.com', 'navyfederal.org', 'penfed.org', 'sofi.com', 'chime.com',
    'hsbc.com', 'hsbc.co.uk', 'barclays.com', 'barclays.co.uk', 'lloydsbank.com', 'natwest.com',
    'monzo.com', 'santander.com', 'rbc.com', 'rbcroyalbank.com', 'scotiabank.com', 'bmo.com',
    'cibc.com', 'commbank.com.au', 'westpac.com.au', 'anz.com', 'anz.com.au', 'nab.com.au',
    // Brokerages and investing
    'schwab.com', 'fidelity.com', 'vanguard.com', 'robinhood.com', 'interactivebrokers.com',
    'etrade.com', 'tdameritrade.com', 'morganstanley.com', 'ml.com', 'merrilledge.com',
    'webull.com', 'public.com', 'm1.com', 'wealthfront.com', 'betterment.com', 'acorns.com',
    // Crypto exchanges
    'coinbase.com', 'kraken.com', 'binance.com', 'binance.us', 'crypto.com', 'gemini.com',
    'okx.com', 'bybit.com', 'bybit.eu', 'kucoin.com', 'bitstamp.net', 'bitfinex.com', 'gate.io',
    'gate.com', 'mexc.com', 'bitget.com', 'htx.com', 'bingx.com', 'upbit.com', 'bithumb.com',
    'lbank.com', 'bitmart.com', 'phemex.com', 'whitebit.com', 'poloniex.com', 'deribit.com',
    'bitmex.com', 'blofin.com', 'weex.com', 'backpack.exchange', 'bitvavo.com', 'xt.com',
    'coinex.com', 'pionex.com', 'toobit.com', 'bullish.com', 'cex.io', 'luno.com', 'bitso.com',
    'bitflyer.com', 'btcc.com', 'ascendex.com', 'swissborg.com', 'nexo.com', 'uphold.com',
    'bitkub.com', 'bitrue.com', 'coinw.com', 'ourbit.com', 'bitunix.com', 'kcex.com', 'hashkey.com',
    'bydfi.com', 'zoomex.com', 'btse.com', 'coins.ph', 'moonpay.com', 'rampnetwork.com',
    'changenow.io', 'simpleswap.io', 'sideshift.ai', 'fixedfloat.com', 'ff.io',
    // Crypto wallets
    'phantom.com', 'phantom.app', 'solflare.com', 'metamask.io', 'metamask.com', 'backpack.app',
    'trustwallet.com', 'rabby.io', 'rainbow.me', 'exodus.com', 'zengo.com', 'glow.app', 'zerion.io',
    // Memecoin trading terminals and bots
    'axiom.trade', 'gmgn.ai', 'tinyastro.io', 'bullx.io', 'padre.gg', 'trojan.com', 'bloombot.app',
    'maestro.trade', 'maestrobots.com', 'bonkbot.io', 'bananagun.io', 'mevx.io', 'ave.ai',
    'fomo.family', 'moonshot.money', 'moonshot.com', 'lab.pro', 'o1.exchange', 'universalx.app',
    'definitive.fi', 'sigma.win', 'basedbot.app', 'dbotx.com', 'uxento.io', 'j7tracker.io',
    'rapidlaunch.io', 'moby.win', 'mobyscreener.com', 'bankr.bot', 'trench.bot', 'trenchpilot.com',
    '3commas.io', 'cryptohopper.com', 'bitsgap.com',
    // Launchpads
    'pump.fun', 'bags.fm', 'bonk.fun', 'letsbonk.fun', 'believe.app', 'boop.fun', 'heaven.xyz',
    'stonkfun.xyz', 'four.meme', 'flap.sh', 'nad.fun', 'sunpump.meme', 'clanker.world',
    'flaunch.gg', 'zora.co', 'virtuals.io', 'pinksale.finance', 'legion.cc', 'metadao.fi',
    // Token charts, prices and market data
    'dexscreener.com', 'birdeye.so', 'dextools.io', 'geckoterminal.com', 'coingecko.com',
    'coinmarketcap.com', 'defined.fi', 'tradingview.com', 'coinglass.com', 'coinalyze.net',
    'hyblockcapital.com', 'velo.xyz', 'cryptorank.io', 'livecoinwatch.com', 'coinpaprika.com',
    'coinhall.org', 'solanatracker.io', 'defillama.com', 'dune.com', 'tokenterminal.com',
    'tokenomist.ai', 'cryptoquant.com', 'glassnode.com', 'santiment.net', 'lunarcrush.com',
    'dexu.ai',
    // Wallet trackers, portfolios and token checkers
    'cielo.finance', 'kolscan.io', 'cabalspy.xyz', 'nansen.ai', 'arkm.com',
    'arkhamintelligence.com', 'lookonchain.com', 'chainedge.io', 'copin.io', 'pumpscope.org',
    'madeonsol.com', 'vybe.fyi', 'debank.com', 'coinstats.app', 'delta.app', 'cointracker.io',
    'cointracker.com', 'koinly.io', 'cointracking.info', 'coinledger.io', 'bubblemaps.io',
    'rugcheck.xyz', 'solsniffer.com', 'tokensniffer.com', 'holderscan.com', 'insightx.network',
    'honeypot.is', 'gopluslabs.io', 'quickintel.io', 'sol-incinerator.com',
    // Block explorers
    'solscan.io', 'solana.fm', 'explorer.solana.com', 'orbmarkets.io', 'solanabeach.io',
    'solanacompass.com', 'etherscan.io', 'bscscan.com', 'basescan.org', 'arbiscan.io',
    'polygonscan.com', 'blockscout.com', 'tronscan.org', 'suiscan.xyz', 'suivision.xyz',
    'tonviewer.com', 'tonscan.org', 'hypurrscan.io', 'blockchain.com', 'mempool.space',
    // Decentralized exchanges, swaps and bridges
    'jup.ag', 'raydium.io', 'orca.so', 'meteora.ag', 'uniswap.org', 'aerodrome.finance', 'aero.xyz',
    'velodrome.finance', 'pancakeswap.finance', 'pancake.xyz', 'sushi.com', 'curve.finance',
    '1inch.com', '1inch.io', 'cow.fi', 'matcha.xyz', 'kyberswap.com', 'velora.xyz', 'fluid.io',
    'thorchain.org', 'thorswap.finance', 'cetus.zone', 'bluefin.io', 'sun.io', 'sunswap.com',
    'ston.fi', 'dedust.io', 'quickswap.exchange', 'camelot.exchange', 'lfj.gg', 'woofi.com',
    'prjx.com', 'jumper.xyz', 'relay.link', 'across.to', 'stargate.finance', 'portalbridge.com',
    'debridge.com', 'mayan.finance', 'rango.exchange', 'bungee.exchange', 'squidrouter.com',
    'houdiniswap.com',
    // Perpetuals and prediction markets
    'hyperliquid.xyz', 'trade.xyz', 'hyperdash.com', 'hyperdash.info', 'insilicoterminal.com',
    'based.one', 'liquid.trade', 'pvp.trade', 'drift.trade', 'phoenix.trade', 'gmtrade.xyz',
    'lighter.xyz', 'asterdex.com', 'dydx.trade', 'gmx.io', 'edgex.exchange', 'paradex.trade',
    'pacifica.fi', 'extended.exchange', 'grvt.io', 'gains.trade', 'aevo.xyz', 'ostium.com',
    'apex.exchange', 'polymarket.com', 'polymarketexchange.com', 'kalshi.com', 'limitless.exchange',
    'predict.fun', 'myriad.markets', 'opinion.trade',
    // Lending, staking and yield
    'kamino.com', 'save.finance', 'loopscale.com', '0.xyz', 'lulo.fi', 'jito.network',
    'marinade.finance', 'sanctum.so', 'aave.com', 'compound.xyz', 'morpho.org', 'euler.finance',
    'spark.finance', 'venus.io', 'lista.org', 'suilend.fi', 'naviprotocol.io', 'lido.fi',
    'ether.fi', 'ethena.fi', 'pendle.finance', 'ondo.finance', 'kinetiq.xyz',
    // NFT and tokenized card marketplaces
    'magiceden.io', 'magiceden.us', 'tensor.trade', 'opensea.io', 'blur.io', 'looksrare.org',
    'rarible.com', 'collectorcrypt.com', 'phygitals.com',
    // Payments
    'paypal.com', 'venmo.com', 'stripe.com', 'squareup.com', 'square.com', 'cash.app', 'wise.com',
    'revolut.com', 'adyen.com', 'braintreegateway.com', 'braintreepayments.com', 'paddle.com',
    'klarna.com', 'affirm.com', 'afterpay.com', 'payoneer.com', 'skrill.com', 'zellepay.com',
    // Tax, payroll and financial dashboards
    'irs.gov', 'ssa.gov', 'treasurydirect.gov', 'tax.service.gov.uk', 'intuit.com', 'hrblock.com',
    'taxact.com', 'freetaxusa.com', 'adp.com', 'gusto.com', 'paychex.com', 'workday.com',
    'myworkday.com', 'rippling.com', 'deel.com', 'xero.com', 'empower.com', 'ynab.com',
    'monarchmoney.com', 'creditkarma.com', 'experian.com', 'equifax.com', 'transunion.com'
  ];
  // Strong naming signals for institutions that aren't on the list.
  const protectedHosts = /\.bank$|creditunion|(?:^|\.)(?:online-?banking|netbanking|ebanking|banking)\./;
  const paymentHost = /^(?:checkout|checkouts|pay|payment|payments|billing|secure-?checkout)\./;
  // Whole path segments only: "/checkout/" matches, "/checkout-bags/" doesn't.
  const paymentPath = /\/(?:checkout|checkouts|payment|payments|billing|gp\/buy)(?:\/|\.|$)/i;

  const cleanHost = host => String(host || '').toLowerCase().replace(/\.+$/, '');
  const isProtected = host => {
    const name = cleanHost(host);
    return protectedHosts.test(name) || protectedDomains.some(domain => name === domain || name.endsWith('.' + domain));
  };
  function protection({hostname, pathname = '/', hash = ''}) {
    const host = cleanHost(hostname);
    if (isProtected(host)) return 'financial';
    // Hash routers put the route after "#".
    if (paymentHost.test(host) || paymentPath.test(pathname) || (hash.startsWith('#/') && paymentPath.test(hash.slice(1)))) return 'payment';
    return null;
  }

  // Places that write their own currency as "$". Generic-use endings such as .co and .tv are left out.
  const dollarEndings = /\.(?:ca|au|nz|hk|sg|tw|mx|ar|cl|uy|do|jm|bs|bb|tt|fj|gy|bm|bn|na|sb|sr|lr|com\.co)$/;
  const dollarRegions = new Set('CA AU NZ HK SG TW MX AR CL CO UY DO JM BS BB TT FJ GY BM BN NA SB SR LR'.split(' '));
  const dollarCodes = new Set('CAD AUD NZD HKD SGD TWD MXN ARS CLP COP UYU DOP JMD BSD BBD TTD FJD GYD BMD BND NAD SBD SRD LRD'.split(' '));
  // currencies: codes the page itself declares, which outrank the address and language.
  function isForeignDollar({host, lang = '', currencies = []}) {
    const declared = currencies.map(code => String(code).trim().toUpperCase());
    if (declared.includes('USD')) return false;
    if (declared.some(code => dollarCodes.has(code))) return true;
    if (dollarEndings.test(cleanHost(host))) return true;
    const region = /^[a-z]{2,3}[-_](?:[a-z]{4}[-_])?([a-z]{2})(?![a-z])/i.exec(lang);
    return Boolean(region) && dollarRegions.has(region[1].toUpperCase());
  }
  globalThis.SolifySites = {cleanHost, isProtected, protection, isForeignDollar};
})();
