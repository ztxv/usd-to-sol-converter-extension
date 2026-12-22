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
    // Crypto exchanges and wallets
    'coinbase.com', 'kraken.com', 'binance.com', 'binance.us', 'crypto.com', 'gemini.com',
    'okx.com', 'bybit.com', 'kucoin.com', 'bitstamp.net', 'bitfinex.com', 'gate.io', 'mexc.com',
    'phantom.com', 'phantom.app', 'solflare.com', 'metamask.io',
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
