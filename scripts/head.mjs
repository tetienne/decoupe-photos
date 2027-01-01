// En-tête des pages et plan du site : ce que lisent les moteurs de recherche et les réseaux sociaux.
const SITE = "https://tetienne.github.io/decoupe-photos/",
  CODE = "https://github.com/tetienne/decoupe-photos",
  ICON =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2323262a'/%3E%3Crect x='8' y='7' width='16' height='18' fill='%23eceae5' transform='rotate(-7 16 16)'/%3E%3Crect x='6' y='5' width='20' height='22' fill='none' stroke='%23ffb84d' stroke-width='2.5'/%3E%3C/svg%3E";
const picture = (name, language) => `${SITE}docs/${name}${language === "fr" ? "" : `.${language}`}.png`;

export function head({ language, fixed, texts, locale, languages }) {
  const { seo } = texts,
    { title } = texts.page,
    url = fixed ? `${SITE}${language}/` : SITE,
    card = {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Découpe photos",
      url,
      description: seo.description,
      inLanguage: fixed ? language : languages,
      image: picture("apercu", language),
      screenshot: picture("demo", language),
      applicationCategory: "MultimediaApplication",
      operatingSystem: "macOS, Windows, Linux",
      browserRequirements: seo.browsers,
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      license: `${CODE}/blob/main/LICENSE`,
      author: { "@type": "Person", name: "tetienne", url: "https://github.com/tetienne" },
      sameAs: CODE,
      featureList: seo.features,
    };
  return `<!DOCTYPE html>
<!-- Découpe photos. Copyright (c) 2026 tetienne. Licence MIT, à conserver dans toute copie : ${CODE}/blob/main/LICENSE -->
<html lang="${language}"${fixed ? " data-fixed" : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta name="description" content="${seo.description}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="author" content="tetienne">
<link rel="canonical" href="${url}">
${languages.map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${l}/">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${SITE}">
<link rel="icon" href="${ICON}"><link rel="license" href="${CODE}/blob/main/LICENSE"><link rel="sitemap" type="application/xml" href="${SITE}sitemap.xml"><link rel="alternate" type="text/plain" href="${SITE}llms.txt" title="llms.txt">
<meta name="theme-color" content="#23262a">
<meta property="og:type" content="website"><meta property="og:locale" content="${locale}"><meta property="og:site_name" content="Découpe photos"><meta property="og:title" content="${title}"><meta property="og:description" content="${seo.description}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${picture("apercu", language)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${seo.imageAlt}"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(card)}</script>`;
}

export function sitemap(languages) {
  const links = [...languages.map((l) => [l, `${SITE}${l}/`]), ["x-default", SITE]]
    .map(([l, url]) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${url}"/>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${["", ...languages.map((l) => `${l}/`)].map((p) => `  <url>\n    <loc>${SITE}${p}</loc>\n${links}\n  </url>`).join("\n")}
</urlset>
`;
}
