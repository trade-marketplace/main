import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";

import { ServiceLoading, ServicePage } from "@/components/site/ServicePage";
import { StructuredData } from "@/components/site/StructuredData";
import { type Category } from "@/lib/cards";
import { serviceStructuredData } from "@/lib/seo";
import { SERVICE_CITIES, type ServiceCity } from "@/server/service-cities";
import { loadService } from "@/server/services";

import { joinServiceWaitlist } from "./services/[trade]/actions";

export function cityParams() {
  return SERVICE_CITIES.map(city => ({ city: city.slug }));
}

export type CityProps = { params: Promise<{ city: string }> };
async function place(params: CityProps["params"]) {
  const { city: slug } = await params;
  const city = SERVICE_CITIES.find(item => item.slug === slug);
  if (!city) notFound();
  return city;
}

const readService = cache((trade: Category, city: ServiceCity) => loadService(trade, undefined, city));

export async function cityMetadata(trade: Category, { params }: CityProps): Promise<Metadata> {
  const city = await place(params);
  const data = await readService(trade, city);
  const path = `/${trade}/${city.slug}`;
  const title = `${data.headline} in ${city.name}, NZ`;
  const description = data.live
    ? `${data.headline} in ${city.name}. ${data.intro} Get a price for your job.`
    : `${data.headline} in ${city.name}. Coming soon. Join the waitlist.`;
  return {
    title, description, alternates: { canonical: path }, openGraph: { title, description, url: path },
    ...(!data.live && { robots: { index: false, follow: true } }),
  };
}

export async function ServiceCityPage({ trade, params }: CityProps & { trade: Category }) {
  const city = await place(params);
  return <Suspense fallback={<ServiceLoading />}><CityContent trade={trade} city={city} /></Suspense>;
}

async function CityContent({ trade, city }: { trade: Category; city: ServiceCity }) {
  const data = await readService(trade, city);
  return <>
    {data.live && <StructuredData data={serviceStructuredData(data)} />}
    <ServicePage key={city.slug} data={data} submit={joinServiceWaitlist} />
  </>;
}
