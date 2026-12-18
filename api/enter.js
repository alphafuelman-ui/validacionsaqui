const { isMobileRequest, isAllowedCountry } = require("./_lib/token");
const { PC_MAC_URL, MOBILE_URL, ALLOWED_COUNTRY } = require("./_lib/config");

async function readRawBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return req.body;
    if (typeof req.body === "string") return Buffer.from(req.body);
    return Buffer.from(JSON.stringify(req.body));
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

function isTextContent(contentType) {
  if (!contentType) return false;
  return /text\/html|text\/css|application\/javascript|text\/javascript|application\/json/i.test(
    contentType
  );
}

function rewriteUpstreamUrls(text, baseOrigin, proxyOrigin) {
  const upstreamHost = baseOrigin.replace(/^https?:\/\//i, "");
  return text
    .replaceAll(baseOrigin, proxyOrigin)
    .replaceAll(`http://${upstreamHost}`, proxyOrigin)
    .replaceAll(`//${upstreamHost}`, proxyOrigin.replace(/^https?:/i, ""));
}

module.exports = async function handler(req, res) {
  try {
    const mobile = isMobileRequest(req.headers);
    const inMexico = isAllowedCountry(req.headers, ALLOWED_COUNTRY);

    res.setHeader("Vary", "User-Agent, Sec-CH-UA-Mobile, x-vercel-ip-country");

    // PC / MacBook / fora do México (ex: Face Ads): redireciona direto para o link externo
    if (!mobile || !inMexico) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      res.writeHead(302, { Location: PC_MAC_URL });
      return res.end();
    }

    // Celular no México: Proxy Reverso mantendo o domínio principal na barra
    const baseOrigin = MOBILE_URL.replace(/\/$/, "");
    const targetUrl = `${baseOrigin}${req.url || "/"}`;

    const host = req.headers["x-forwarded-host"] || req.headers.host || "";
    const proto = req.headers["x-forwarded-proto"] || "https";
    const proxyOrigin = host ? `${proto}://${host}` : "";

    const method = (req.method || "GET").toUpperCase();
    const headers = {
      "user-agent": req.headers["user-agent"] || "",
      accept: req.headers["accept"] || "*/*",
      "accept-language": req.headers["accept-language"] || "es-MX,es;q=0.9,en;q=0.8",
      "x-proxy-key": process.env.PROXY_KEY || "klivo-mx-2026",
    };

    if (req.headers["content-type"]) {
      headers["content-type"] = req.headers["content-type"];
    }
    if (req.headers.cookie) {
      headers.cookie = req.headers.cookie;
    }

    const fetchOptions = {
      method,
      headers,
      redirect: "manual",
    };

    if (method !== "GET" && method !== "HEAD") {
      const body = await readRawBody(req);
      if (body && body.length > 0) {
        fetchOptions.body = body;
      }
    }

    const upstreamRes = await fetch(targetUrl, fetchOptions);

    if (typeof upstreamRes.headers.getSetCookie === "function") {
      const cookies = upstreamRes.headers.getSetCookie();
      if (cookies.length > 0) {
        const rewrittenCookies = cookies.map((c) =>
          c.replace(/;\s*domain=[^;]+/gi, "")
        );
        res.setHeader("Set-Cookie", rewrittenCookies);
      }
    }

    const contentType = upstreamRes.headers.get("content-type") || "";
    if (contentType) {
      res.setHeader("Content-Type", contentType);
    }

    const isStaticAsset =
      /^image\/|^font\/|text\/css|application\/javascript|text\/javascript/i.test(
        contentType
      ) || /\.(jpg|jpeg|png|gif|webp|svg|ico|css|js|woff2?)(\?|$)/i.test(req.url || "");

    if (isStaticAsset) {
      res.setHeader("Cache-Control", "public, max-age=300");
    } else {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    }

    if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
      const location = upstreamRes.headers.get("location");
      if (location) {
        const finalLocation = proxyOrigin
          ? rewriteUpstreamUrls(location, baseOrigin, proxyOrigin)
          : location;
        res.writeHead(upstreamRes.status, { Location: finalLocation });
        return res.end();
      }
    }

    if (proxyOrigin && isTextContent(contentType)) {
      const rawText = await upstreamRes.text();
      const rewritten = rewriteUpstreamUrls(rawText, baseOrigin, proxyOrigin);
      return res.status(upstreamRes.status).end(Buffer.from(rewritten, "utf8"));
    }

    const buffer = Buffer.from(await upstreamRes.arrayBuffer());
    return res.status(upstreamRes.status).end(buffer);
  } catch (err) {
    return res.status(502).send("Erro ao carregar a pagina.");
  }
};
