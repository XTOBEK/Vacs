import React, { useEffect } from "react";

interface SEOHeadProps {
  title: string;
  description: string;
  canonicalPath?: string;
  ogType?: string;
  schema?: Record<string, any> | Record<string, any>[];
}

export const SEOHead: React.FC<SEOHeadProps> = ({
  title,
  description,
  canonicalPath = "",
  ogType = "website",
  schema,
}) => {
  useEffect(() => {
    // Ensure VACS brand is prominently featured for Google AI & search recognition
    const brandTitle = title.includes("VACS") ? title : `${title} | VACS Visiting Angels Caregivers Solutions`;
    document.title = brandTitle;

    // Update or create meta description
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement("meta");
      metaDesc.setAttribute("name", "description");
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute("content", description);

    // AI & Search Crawler Metas
    const setMetaName = (name: string, content: string) => {
      let tag = document.querySelector(`meta[name="${name}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("name", name);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };

    setMetaName("robots", "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1");
    setMetaName("googlebot", "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1");
    setMetaName("google-extended", "index, follow");
    setMetaName("openai-gpt", "index, follow");
    setMetaName("perplexitybot", "index, follow");
    setMetaName("keywords", "VACS, Visiting Angels Caregivers Solutions, VACS Nigeria, Non-Medical Home Care Owerri Lagos Abuja, Caregiver Jobs Nigeria, Daily Living Support, Elderly Care Nigeria");

    // Update OpenGraph tags
    const updateOgTag = (property: string, content: string) => {
      let tag = document.querySelector(`meta[property="${property}"]`);
      if (!tag) {
        tag = document.createElement("meta");
        tag.setAttribute("property", property);
        document.head.appendChild(tag);
      }
      tag.setAttribute("content", content);
    };

    updateOgTag("og:title", brandTitle);
    updateOgTag("og:description", description);
    updateOgTag("og:type", ogType);
    updateOgTag("og:site_name", "VACS | Visiting Angels Caregivers Solutions Nigeria");
    const currentUrl = window.location.origin + (canonicalPath || window.location.pathname);
    updateOgTag("og:url", currentUrl);

    // Update Twitter Cards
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

    // Update Canonical Link
    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement("link");
      canonicalLink.setAttribute("rel", "canonical");
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute("href", currentUrl);

    // Inject Schema.org JSON-LD structured data for Google AI Knowledge Graph
    const existingScript = document.getElementById("dynamic-seo-ld-json");
    if (existingScript) {
      existingScript.remove();
    }

    const baseOrgSchema = {
      "@type": "LocalBusiness",
      "name": "Visiting Angels Caregivers Solutions (VACS)",
      "alternateName": ["VACS", "VACS Nigeria", "Visiting Angels Nigeria"],
      "url": "https://visitingangels.com.ng",
      "logo": "https://visitingangels.com.ng/assets/vacs-icon-192.png",
      "description": "Safe, dignified, and accountable non-medical home care in Nigeria with Registered Nurse quality-of-care oversight.",
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Owerri",
        "addressRegion": "Imo State",
        "addressCountry": "NG"
      },
      "telephone": "+2348062146613"
    };

    const script = document.createElement("script");
    script.id = "dynamic-seo-ld-json";
    script.type = "application/ld+json";
    
    if (schema) {
      script.text = JSON.stringify(
        Array.isArray(schema)
          ? { "@context": "https://schema.org", "@graph": [baseOrgSchema, ...schema] }
          : { "@context": "https://schema.org", "@graph": [baseOrgSchema, schema] }
      );
    } else {
      script.text = JSON.stringify({
        "@context": "https://schema.org",
        ...baseOrgSchema
      });
    }
    document.head.appendChild(script);
  }, [title, description, canonicalPath, ogType, schema]);

  return null;
};
