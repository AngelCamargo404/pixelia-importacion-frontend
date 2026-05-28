import type { BrowserCapturedProduct, ExtractedPriceTier } from "./types";

const browserCaptureHashKey = "browserCapture";

function runAlibabaBrowserCapture(returnUrl: string) {
  const browserCaptureHashKey = "browserCapture";

  const cleanText = (value: unknown) => {
    if (typeof value !== "string") {
      return null;
    }

    const cleaned = value.replace(/\s+/g, " ").trim();
    return cleaned || null;
  };

  const readMeta = (selector: string, attribute = "content") => {
    const element = document.querySelector(selector);
    const rawValue = element?.getAttribute(attribute) ?? "";
    return cleanText(rawValue);
  };

  const isVisible = (element: Element | null) => {
    if (!(element instanceof HTMLElement)) {
      return false;
    }

    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      style.opacity !== "0" &&
      rect.width > 0 &&
      rect.height > 0
    );
  };

  const scoreByViewport = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    let score = 0;

    if (rect.top >= 0 && rect.top < window.innerHeight * 0.72) {
      score += 3;
    }

    if (rect.left >= window.innerWidth * 0.5) {
      score += 3;
    }

    if (rect.top >= 0 && rect.top < 420) {
      score += 2;
    }

    return score;
  };

  const findVisibleTextCandidate = (
    matcher: (text: string) => boolean,
    scorer?: (element: HTMLElement, text: string) => number,
  ) => {
    const elements = [...document.querySelectorAll("body *")]
      .filter((element): element is HTMLElement => element instanceof HTMLElement)
      .filter(isVisible)
      .map((element) => ({
        element,
        text: cleanText(element.innerText),
      }))
      .filter((entry): entry is { element: HTMLElement; text: string } => Boolean(entry.text))
      .filter((entry) => matcher(entry.text));

    if (elements.length === 0) {
      return null;
    }

    return [...elements]
      .sort((left, right) => {
        const leftScore = (scorer ? scorer(left.element, left.text) : 0) + scoreByViewport(left.element);
        const rightScore = (scorer ? scorer(right.element, right.text) : 0) + scoreByViewport(right.element);
        return rightScore - leftScore;
      })[0] ?? null;
  };

  const parseMoney = (value: string | null) => {
    if (!value) {
      return null;
    }

    const match = value.match(/-?\d[\d.,\s]*/);
    const numericToken = cleanText(match?.[0] ?? null);
    if (!numericToken) {
      return null;
    }

    const normalizedToken = (() => {
      const compactToken = numericToken.replace(/\s+/g, "");
      const spaceSeparatedParts = numericToken.split(/\s+/).filter(Boolean);

      if (!compactToken.includes(",") && !compactToken.includes(".") && spaceSeparatedParts.length > 1) {
        const decimalPart = spaceSeparatedParts[spaceSeparatedParts.length - 1] ?? "";
        const integerPart = spaceSeparatedParts.slice(0, -1).join("");

        if (/^\d{2}$/.test(decimalPart) && /^\d+$/.test(integerPart)) {
          return `${integerPart}.${decimalPart}`;
        }

        return spaceSeparatedParts.join("");
      }

      const lastComma = compactToken.lastIndexOf(",");
      const lastDot = compactToken.lastIndexOf(".");

      if (lastComma === -1 && lastDot === -1) {
        return compactToken;
      }

      const decimalSeparator =
        lastComma !== -1 && lastDot !== -1
          ? lastComma > lastDot
            ? ","
            : "."
          : (() => {
              const separator = lastComma !== -1 ? "," : ".";
              const separatorIndex = separator === "," ? lastComma : lastDot;
              const digitsAfterSeparator = compactToken.length - separatorIndex - 1;

              return digitsAfterSeparator > 0 && digitsAfterSeparator <= 2 ? separator : null;
            })();

      if (!decimalSeparator) {
        return compactToken.replace(/[.,]/g, "");
      }

      const segments = compactToken.split(decimalSeparator);
      const decimalSegment = segments.pop() ?? "";
      const integerSegment = segments.join("").replace(/[.,]/g, "");
      return `${integerSegment || "0"}.${decimalSegment}`;
    })();

    const parsed = Number(normalizedToken);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const parseCurrency = (value: string | null) => {
    if (!value) {
      return null;
    }

    const normalized = value.toUpperCase();
    if (normalized.includes("USD") || normalized.includes("US $") || normalized.includes("$")) {
      return "USD";
    }

    const match = normalized.match(/\b[A-Z]{3}\b/);
    return match?.[0] ?? null;
  };

  const parseVisiblePriceText = (text: string | null) => {
    if (!text) {
      return null;
    }

    const match = text.match(/((?:USD|US\s*\$|\$)\s*\d[\d.,\s]*(?:\s*-\s*(?:USD|US\s*\$|\$)?\s*\d[\d.,\s]*)?)/i);
    return cleanText(match?.[1] ?? null);
  };

  const parsePriceRange = (value: string | null) => {
    if (!value) {
      return { maxPrice: null, minPrice: null };
    }

    const matches = [...value.matchAll(/-?\d[\d.,\s]*/g)].map((match) => parseMoney(match[0]));
    const validMatches = matches.filter((item) => Number.isFinite(item));

    if (validMatches.length === 0) {
      return { maxPrice: null, minPrice: null };
    }

    return {
      minPrice: validMatches[0] ?? null,
      maxPrice: validMatches.length > 1 ? validMatches[validMatches.length - 1] : validMatches[0] ?? null,
    };
  };

  const parseMoq = (text: string | null) => {
    if (!text) {
      return null;
    }

    const match = text.match(/(?:MOQ|Min\.?\s*Order|Minimum\s*Order|Cantidad\s*m[ií]nima\s*de\s*compra)\D{0,80}(\d[\d,.]*)/i);
    if (!match) {
      return null;
    }

    const parsed = Number(match[1].replace(/[,.]/g, ""));
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
  };

  const parseQuantityToken = (value: string | null) => {
    if (!value) {
      return null;
    }

    const parsed = Number(value.replace(/[^\d]/g, ""));
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : null;
  };

  const parseAlibabaProductId = (url: string) => {
    const match = url.match(/_(\d{8,})\.html/i) ?? url.match(/[?&](?:productId|id)=(\d{8,})/i);
    return match?.[1] ?? null;
  };

  const parseAlibabaTitleFromUrl = (url: string) => {
    const match = url.match(/\/product-detail\/([^/?#]+?)(?:_(\d{8,}))?\.html/i);
    const rawSlug = match?.[1];
    if (!rawSlug) {
      return null;
    }

    return decodeURIComponent(rawSlug)
      .replace(/\+/g, " ")
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  };

  const extractJsonArrayFragment = (html: string, key: string) => {
    const keyToken = `"${key}":`;
    const keyIndex = html.indexOf(keyToken);
    if (keyIndex < 0) {
      return null;
    }

    const arrayStart = html.indexOf("[", keyIndex + keyToken.length);
    if (arrayStart < 0) {
      return null;
    }

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let index = arrayStart; index < html.length; index += 1) {
      const current = html[index];

      if (inString) {
        if (escaped) {
          escaped = false;
          continue;
        }

        if (current === "\\") {
          escaped = true;
          continue;
        }

        if (current === "\"") {
          inString = false;
        }

        continue;
      }

      if (current === "\"") {
        inString = true;
        continue;
      }

      if (current === "[") {
        depth += 1;
        continue;
      }

      if (current === "]") {
        depth -= 1;

        if (depth === 0) {
          return html.slice(arrayStart, index + 1);
        }
      }
    }

    return null;
  };

  const normalizePriceTierLabel = (label: string | null, minQuantity: number, maxQuantity: number | null) => {
    const normalized = cleanText(label)
      ?.replace(/â‰¥/g, ">=")
      .replace(/\u2265/g, ">=")
      .replace(/\bpieces?\b/gi, "unidades")
      .replace(/\bpcs?\b/gi, "unidades");

    if (normalized) {
      return normalized;
    }

    return maxQuantity === null ? `>= ${minQuantity} unidades` : `${minQuantity}-${maxQuantity} unidades`;
  };

  const formatTierPriceText = (resolvedCurrency: string | null, unitPrice: number, fallbackText: string | null) => {
    if (!resolvedCurrency) {
      return fallbackText;
    }

    return `${resolvedCurrency} ${Number.isInteger(unitPrice) ? String(unitPrice) : unitPrice.toFixed(2).replace(/\.00$/, "")}`;
  };

  const parseVisiblePriceTiers = (text: string | null, currency: string | null) => {
    const normalizedText = cleanText(text)
      ?.replace(/Ã¢â€°Â¥/g, ">=")
      .replace(/\u2265/g, ">=")
      .replace(/\bpieces?\b/gi, "unidades")
      .replace(/\bpcs?\b/gi, "unidades");

    if (!normalizedText) {
      return [] as ExtractedPriceTier[];
    }

    const quantityMatches = [
      ...normalizedText.matchAll(/(?:(\d[\d,.\s]*)\s*-\s*(\d[\d,.\s]*)|(?:>=|>)\s*(\d[\d,.\s]*))\s*unidades/gi),
    ];

    if (quantityMatches.length === 0) {
      return [] as ExtractedPriceTier[];
    }

    const firstQuantityIndex = quantityMatches[0]?.index ?? 0;
    const priceTokens = [...normalizedText.slice(firstQuantityIndex).matchAll(/(?:USD|US\s*\$|\$)\s*\d[\d.,\s]*/gi)]
      .map((match) => cleanText(match[0]))
      .filter((token): token is string => Boolean(token));

    if (priceTokens.length < quantityMatches.length) {
      return [] as ExtractedPriceTier[];
    }

    const alignedPriceTokens = priceTokens.slice(-quantityMatches.length);

    return quantityMatches
      .map((match, index) => {
        const minQuantity = parseQuantityToken(match[3] ?? match[1] ?? null);
        const maxQuantity = match[3] ? null : parseQuantityToken(match[2] ?? null);
        const unitPrice = parseMoney(alignedPriceTokens[index] ?? null);

        if (!minQuantity || unitPrice === null || !Number.isFinite(unitPrice)) {
          return null;
        }

        return {
          minQuantity,
          maxQuantity,
          unitPrice,
          priceText: formatTierPriceText(currency ?? parseCurrency(alignedPriceTokens[index] ?? null), unitPrice, alignedPriceTokens[index] ?? null),
          ladderLabel: normalizePriceTierLabel(cleanText(match[0] ?? null), minQuantity, maxQuantity),
        };
      })
      .filter((tier): tier is ExtractedPriceTier => Boolean(tier));
  };

  const parsePriceTiers = (
    html: string,
    referencePrice: number | null,
    currency: string | null,
    visiblePriceTiers: ExtractedPriceTier[] = [],
  ) => {
    const fragment = extractJsonArrayFragment(html, "priceList");
    if (!fragment) {
      return [] as ExtractedPriceTier[];
    }

    try {
      const parsed = JSON.parse(fragment) as Array<{
        formatLadder?: unknown;
        formatPrice?: unknown;
        maxQuantity?: unknown;
        minQuantity?: unknown;
        price?: unknown;
      }>;

      const rawTiers = parsed
        .map((tier) => {
          const minQuantity = Number(tier.minQuantity);
          const maxQuantityValue = Number(tier.maxQuantity);
          const rawPrice = Number(tier.price);

          if (!Number.isFinite(minQuantity) || !Number.isFinite(rawPrice)) {
            return null;
          }

          return {
            formatLadder: cleanText(typeof tier.formatLadder === "string" ? tier.formatLadder : null),
            formatPrice: cleanText(typeof tier.formatPrice === "string" ? tier.formatPrice : null),
            maxQuantity: Number.isFinite(maxQuantityValue) && maxQuantityValue >= 0 ? Math.floor(maxQuantityValue) : null,
            minQuantity: Math.floor(minQuantity),
            rawPrice,
          };
        })
        .filter(
          (
            tier,
          ): tier is {
            formatLadder: string | null;
            formatPrice: string | null;
            maxQuantity: number | null;
            minQuantity: number;
            rawPrice: number;
          } => Boolean(tier),
        )
        .sort((left, right) => left.minQuantity - right.minQuantity);

      const visibleReferenceTier =
        visiblePriceTiers.find((visibleTier) => rawTiers.some((rawTier) => rawTier.minQuantity === visibleTier.minQuantity)) ?? null;
      const rawReferenceTier =
        (visibleReferenceTier
          ? rawTiers.find((rawTier) => rawTier.minQuantity === visibleReferenceTier.minQuantity)
          : null) ?? null;
      const positiveRawPrices = rawTiers.map((tier) => tier.rawPrice).filter((value) => value > 0);
      const lowestRawPrice = positiveRawPrices.length > 0 ? Math.min(...positiveRawPrices) : null;
      const multiplier =
        visibleReferenceTier && rawReferenceTier && rawReferenceTier.rawPrice > 0
          ? visibleReferenceTier.unitPrice / rawReferenceTier.rawPrice
          : referencePrice && lowestRawPrice
            ? referencePrice / lowestRawPrice
            : 1;
      const resolvedCurrency =
        currency ??
        (visibleReferenceTier?.priceText ? parseCurrency(visibleReferenceTier.priceText)?.toUpperCase() ?? null : null);

      return rawTiers.map((tier) => {
        const unitPrice = Math.round((tier.rawPrice * multiplier + Number.EPSILON) * 100) / 100;

        return {
          minQuantity: tier.minQuantity,
          maxQuantity: tier.maxQuantity,
          unitPrice,
          priceText: formatTierPriceText(resolvedCurrency, unitPrice, tier.formatPrice),
          ladderLabel: normalizePriceTierLabel(tier.formatLadder, tier.minQuantity, tier.maxQuantity),
        };
      });
    } catch {
      return [] as ExtractedPriceTier[];
    }
  };

  const selectPriceTierForQuantity = (priceTiers: ExtractedPriceTier[], quantity: number | null) => {
    if (priceTiers.length === 0) {
      return null;
    }

    if (!quantity || quantity <= 0) {
      return priceTiers[0] ?? null;
    }

    return (
      priceTiers.find((tier) => quantity >= tier.minQuantity && (tier.maxQuantity === null || quantity <= tier.maxQuantity)) ??
      [...priceTiers].reverse().find((tier) => quantity >= tier.minQuantity) ??
      priceTiers[0] ??
      null
    );
  };

  if (!location.hostname.toLowerCase().includes("alibaba.")) {
    window.alert("Abre primero una ficha de producto de Alibaba antes de usar esta captura.");
    return;
  }

  const html = document.documentElement?.outerHTML ?? "";
  const pageText = cleanText(document.body?.innerText ?? html) ?? "";
  const canonicalUrl = readMeta('link[rel="canonical"]', "href");
  const sourceUrl = canonicalUrl ?? `${location.origin}${location.pathname}`;
  const fallbackPriceText =
    readMeta('meta[property="og:price:amount"]') ??
    readMeta('meta[property="product:price:amount"]') ??
    parseVisiblePriceText(pageText);
  const visibleTierBlockCandidate = findVisibleTextCandidate(
    (text) => parseVisiblePriceTiers(text, null).length >= 2,
    (element, text) => {
      const parsedTiers = parseVisiblePriceTiers(text, null);
      const rect = element.getBoundingClientRect();
      let score = parsedTiers.length * 12;

      if (rect.left >= window.innerWidth * 0.55) {
        score += 8;
      }

      if (rect.top >= 0 && rect.top < 520) {
        score += 6;
      }

      if (text.length <= 260) {
        score += 4;
      }

      return score;
    },
  );
  const visiblePriceTiers = parseVisiblePriceTiers(visibleTierBlockCandidate?.text ?? null, null);
  const visiblePriceCandidate = findVisibleTextCandidate(
    (text) => /(?:USD|US\s*\$|\$)\s*\d[\d.,\s]*(?:\s*-\s*(?:USD|US\s*\$|\$)?\s*\d[\d.,\s]*)?/i.test(text) && text.length <= 120,
    (element, text) => {
      const fontSize = Number.parseFloat(window.getComputedStyle(element).fontSize || "16");
      let score = fontSize;
      if (/(?:USD|US\s*\$)/i.test(text)) {
        score += 10;
      }
      if (/\d+\s*-\s*\d+/.test(text)) {
        score += 8;
      }
      if (text.length <= 24) {
        score += 4;
      }
      return score;
    },
  );
  const visiblePriceText =
    visiblePriceTiers[0]?.priceText ??
    parseVisiblePriceText(visiblePriceCandidate?.text ?? null) ??
    fallbackPriceText;
  const currency =
    (
      readMeta('meta[property="og:price:currency"]') ??
      readMeta('meta[property="product:price:currency"]') ??
      parseCurrency(visibleTierBlockCandidate?.text ?? null) ??
      parseCurrency(visiblePriceText)
    )?.toUpperCase() ??
    "USD";
  const parsedPriceRange = parsePriceRange(visiblePriceText);
  const fallbackPrice = visiblePriceTiers[0]?.unitPrice ?? parsedPriceRange.minPrice ?? parseMoney(visiblePriceText);
  const parsedPriceTiers = parsePriceTiers(html, fallbackPrice, currency, visiblePriceTiers).slice(0, 12);
  const priceTiers = (parsedPriceTiers.length > 0 ? parsedPriceTiers : visiblePriceTiers).slice(0, 12);
  const visibleMoqCandidate = findVisibleTextCandidate(
    (text) => /(?:MOQ|Min\.?\s*Order|Minimum\s*Order|Cantidad\s*m[ií]nima\s*de\s*compra)/i.test(text) && text.length <= 90,
    (element, text) => {
      let score = 0;
      if (/\d/.test(text)) {
        score += 5;
      }
      if (text.length <= 50) {
        score += 4;
      }
      return score;
    },
  );
  const moq =
    parseMoq(visibleMoqCandidate?.text ?? null) ??
    visiblePriceTiers[0]?.minQuantity ??
    parseMoq(pageText) ??
    priceTiers[0]?.minQuantity ??
    null;
  const matchedPriceTier = selectPriceTierForQuantity(priceTiers, moq);
  const supplierLinkCandidates = [...document.querySelectorAll("a[href]")]
    .filter((element): element is HTMLAnchorElement => element instanceof HTMLAnchorElement)
    .filter(isVisible)
    .map((element) => ({
      element,
      text: cleanText(element.innerText),
    }))
    .filter((entry): entry is { element: HTMLAnchorElement; text: string } => Boolean(entry.text))
    .filter((entry) => {
      const href = entry.element.href;
      return (
        !href.includes("/product-detail/") &&
        !href.includes("/all-categories") &&
        !href.includes("/trade/search") &&
        !/reseñ|review|verified|protecciones|centro del comprador|vende en alibaba/i.test(entry.text)
      );
    })
    .sort((left, right) => {
      const leftRect = left.element.getBoundingClientRect();
      const rightRect = right.element.getBoundingClientRect();
      const leftScore =
        (/[A-Z][a-z].+(Limited|Ltd|Technology|Digital|Co\.)/i.test(left.text) ? 20 : 0) +
        (leftRect.top > 120 && leftRect.top < 360 ? 8 : 0) +
        (leftRect.left < window.innerWidth * 0.65 ? 6 : 0) +
        (left.text.length > 8 && left.text.length < 80 ? 5 : 0);
      const rightScore =
        (/[A-Z][a-z].+(Limited|Ltd|Technology|Digital|Co\.)/i.test(right.text) ? 20 : 0) +
        (rightRect.top > 120 && rightRect.top < 360 ? 8 : 0) +
        (rightRect.left < window.innerWidth * 0.65 ? 6 : 0) +
        (right.text.length > 8 && right.text.length < 80 ? 5 : 0);
      return rightScore - leftScore;
    });
  const supplierLink = supplierLinkCandidates[0]?.element;
  const titleCandidate =
    cleanText(document.querySelector("h1")?.textContent ?? null) ??
    readMeta('meta[property="og:title"]') ??
    cleanText(document.title);
  const productTitle =
    titleCandidate && !/product not available|product unavailable|not found/i.test(titleCandidate)
      ? titleCandidate
      : parseAlibabaTitleFromUrl(sourceUrl) ?? "Producto por validar";
  const payload = {
    sourceUrl,
    sourceDomain: location.hostname,
    supplierUrl: supplierLink?.href ?? null,
    alibabaProductId: parseAlibabaProductId(sourceUrl),
    productTitle,
    supplierName:
      cleanText(supplierLink?.textContent ?? null) ??
      readMeta('meta[property="og:site_name"]') ??
      "Alibaba",
    imageUrl:
      readMeta('meta[property="og:image"]') ??
      (document.querySelector('img[src^="http"]') as HTMLImageElement | null)?.src ??
      null,
    description: cleanText(readMeta('meta[property="og:description"]') ?? null)?.slice(0, 1200) ?? null,
    moq,
    currency,
    price: matchedPriceTier?.unitPrice ?? fallbackPrice,
    matchedPriceTierLabel: matchedPriceTier?.ladderLabel ?? (moq && fallbackPrice ? `MOQ ${moq}+` : null),
    priceTiers:
      priceTiers.length > 0
        ? priceTiers
        : moq && fallbackPrice
          ? [
              {
                minQuantity: moq,
                maxQuantity: null,
                unitPrice: fallbackPrice,
                priceText:
                  visiblePriceText ??
                  `${currency} ${parsedPriceRange.minPrice ?? fallbackPrice}${parsedPriceRange.maxPrice && parsedPriceRange.maxPrice !== fallbackPrice ? `-${parsedPriceRange.maxPrice}` : ""}`,
                ladderLabel: `MOQ ${moq}+`,
              },
            ]
          : [],
    capturedAt: new Date().toISOString(),
  };

  try {
    const encodedPayload = encodeURIComponent(JSON.stringify(payload));
    window.location.href = `${returnUrl}${returnUrl.includes("#") ? "&" : "#"}${browserCaptureHashKey}=${encodedPayload}`;
  } catch (error) {
    window.alert(error instanceof Error ? error.message : "No pudimos preparar la captura del producto.");
  }
}

export function buildAlibabaCaptureBookmarklet(returnUrl: string) {
  return `javascript:(${runAlibabaBrowserCapture.toString()})(${JSON.stringify(returnUrl)})`;
}

export function readBrowserCapturedProductFromHash(hash: string) {
  const normalizedHash = hash.startsWith("#") ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(normalizedHash);
  const rawPayload = hashParams.get(browserCaptureHashKey);

  if (!rawPayload) {
    return null;
  }

  try {
    return JSON.parse(decodeURIComponent(rawPayload)) as BrowserCapturedProduct;
  } catch {
    return null;
  }
}

export function stripBrowserCapturedProductFromHash(hash: string) {
  const normalizedHash = hash.startsWith("#") ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(normalizedHash);
  hashParams.delete(browserCaptureHashKey);
  const nextHash = hashParams.toString();
  return nextHash ? `#${nextHash}` : "";
}
