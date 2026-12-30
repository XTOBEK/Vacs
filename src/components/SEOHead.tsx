import React, { useEffect } from "react";

interface SEOHeadProps {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath?: string;
  ogType?: string;
  ogImage?: string;
  schema?: Record<string, any> | Record<string, any>[];
}

export const SEOHead: React.FC<SEOHeadProps> = ({
  title,
  description,
  keywords,
  canonicalPath = "",
  ogType = "website",
  ogImage = "/og-vacs-preview.jpg",
  schema,
}) => {
  useEffect(() => {
    const brandTitle = title.includes("VACS")
      ? title
      : `${title} | VACS Home Care & Training Academy`;
    document.title = brandTitle;

    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute("content", description);

    const setMetaName = (name: string, content: string) => {
      let tag = document.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("name", name);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };

    setMetaName(
      "robots",
      "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
    );
    setMetaName(
      "googlebot",
      "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1"
    );
    setMetaName("google-extended", "index, follow");
    setMetaName("openai-gpt", "index, follow");
    setMetaName("perplexitybot", "index, follow");
    setMetaName(
      "keywords",
      keywords ||
        "home caregiver, live-in home caregiver, caregiver service, caregiver jobs, caregiver jobs near me, non-medical home care Nigeria, VACS, Visiting Angels Caregivers Solutions"
    );

    const updateOgTag = (property: string, content: string) => {
      let tag = document.querySelector(`meta[property="${property}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("property", property);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };

    const rawPath = (canonicalPath || window.location.pathname || "/")
      .split("?")[0]
      .split("#")[0];
    const normalizedPath =
      rawPath.length > 1 ? rawPath.replace(/\/+$/, "") : rawPath || "/";
    const canonicalOrigin = window.location.hostname.endsWith("visitingangels.com.ng")
      ? "https://visitingangels.com.ng"
      : window.location.origin;
    const currentUrl = `${canonicalOrigin}${normalizedPath}`;
    const resolvedOgImage = ogImage.startsWith("http")
      ? ogImage
      : `${canonicalOrigin}${ogImage.startsWith("/") ? ogImage : `/${ogImage}`}`;

    updateOgTag("og:title", brandTitle);
    updateOgTag("og:description", description);
    updateOgTag("og:type", ogType);
    updateOgTag("og:site_name", "VACS | Visiting Angels Caregivers Solutions Nigeria");
    updateOgTag("og:url", currentUrl);
    updateOgTag("og:image", resolvedOgImage);
    updateOgTag("og:image:secure_url", resolvedOgImage);
    updateOgTag(
      "og:image:alt",
      "Visiting Angels Caregivers Solutions Home Care & VACS Training Academy"
    );

    const updateTwitterTag = (name: string, content: string) => {
      let tag = document.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("name", name);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };

    updateTwitterTag("twitter:card", "summary_large_image");
    updateTwitterTag("twitter:title", brandTitle);
    updateTwitterTag("twitter:description", description);
    updateTwitterTag("twitter:image", resolvedOgImage);

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement("link");
      canonicalLink.setAttribute("rel", "canonical");
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute("href", currentUrl);

    const existingScript = document.getElementById("dynamic-seo-ld-json");
    if (existingScript) {
      existingScript.remove();
    }

    const baseOrgSchema = {
      "@type": "LocalBusiness",
      "@id": "https://visitingangels.com.ng/#organization",
      name: "Visiting Angels Caregivers Solutions (VACS)",
      alternateName: ["VACS", "VACS Nigeria", "Visiting Angels Nigeria"],
      url: "https://visitingangels.com.ng",
      logo: "https://visitingangels.com.ng/pwa-512x512.png",
      image: resolvedOgImage,
      description:
        "Safe, dignified, and accountable non-medical home care in Nigeria with structured quality-of-care supervision.",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Unit #1, FXHH+8X5, Ogbosisi Road / Umuguma Road corridor",
        addressLocality: "New Owerri",
        addressRegion: "Imo State",
        postalCode: "460281",
        addressCountry: "NG",
      },
      telephone: "+2348062146613",
    };

    const academySchema = {
      "@type": "EducationalOrganization",
      "@id": "https://visitingangels.com.ng/academy#school",
      name: "VACS Caregiver Training Academy",
      url: "https://visitingangels.com.ng/academy",
      logo: "https://visitingangels.com.ng/pwa-512x512.png",
      image: resolvedOgImage,
      description:
        "Certified VACS E-Academy training school preparing PCA, HCA, SCA I, and SCA II non-medical caregivers across Nigeria.",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Unit #1, FXHH+8X5, Ogbosisi Road / Umuguma Road corridor",
        addressLocality: "New Owerri",
        addressRegion: "Imo State",
        postalCode: "460281",
        addressCountry: "NG",
      },
      telephone: "+2348062146613",
    };

    const script = document.createElement("script");
    script.id = "dynamic-seo-ld-json";
    script.type = "application/ld+json";

    if (schema) {
      script.text = JSON.stringify(
        Array.isArray(schema)
          ? {
              "@context": "https://schema.org",
              "@graph": [baseOrgSchema, academySchema, ...schema],
            }
          : {
              "@context": "https://schema.org",
              "@graph": [baseOrgSchema, academySchema, schema],
            }
      );
    } else {
      script.text = JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [baseOrgSchema, academySchema],
      });
    }
    document.head.appendChild(script);
  }, [title, description, keywords, canonicalPath, ogType, ogImage, schema]);

  return null;
};
