function isMobileRequest(headers) {
  const chMobile = headers["sec-ch-ua-mobile"];
  if (chMobile === "?1") return true;
  if (chMobile === "?0") return false;

  const ua = headers["user-agent"] || "";
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|FBAN|FBAV|Instagram|TikTok/i.test(
    ua
  );
}

function isAllowedCountry(headers, allowedCountry) {
  if (!allowedCountry) return true;
  const country = (
    headers["cf-ipcountry"] ||
    headers["x-vercel-ip-country"] ||
    ""
  ).toUpperCase();
  return country === allowedCountry.toUpperCase();
}

module.exports = {
  isMobileRequest,
  isAllowedCountry,
};
