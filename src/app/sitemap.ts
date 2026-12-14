import type { MetadataRoute } from "next";

import { absoluteUrl, PUBLIC_SITE_PATHS } from "@/lib/seo";
import { loadHelpArticles } from "@/server/help/articles";
import { loadCoverage } from "@/server/geo/coverage-settings";
import { coveredCities } from "@/server/service-cities";
import { enabledServiceCategories, SERVICE_CONTENT } from "@/server/services";

// Location availability follows the office settings without a redeploy.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, cities, enabled] = await Promise.all([
    loadHelpArticles(),
    loadCoverage().then(coveredCities).catch(() => {
      // A settings outage must not take the existing sitemap down or advertise an unverified area.
      console.error("Location coverage unavailable for sitemap.");
      return [];
    }),
    enabledServiceCategories(),
  ]);
  return [
    ...PUBLIC_SITE_PATHS.map(path => ({ url: absoluteUrl(path) })),
    ...Object.values(SERVICE_CONTENT).filter(service => service.live).map(service => ({ url: absoluteUrl(`/services/${service.category}`) })),
    ...enabled.filter(trade => SERVICE_CONTENT[trade].live).flatMap(trade =>
      cities.map(city => ({ url: absoluteUrl(`/${trade}/${city.slug}`) }))),
    ...articles.map(article => ({ url: absoluteUrl(`/help/${article.slug}`), lastModified: article.updated })),
  ];
}
