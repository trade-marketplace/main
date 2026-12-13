import { cityMetadata, cityParams, ServiceCityPage, type CityProps } from "../../ServiceCityPage";

const trade = "construction";
export const dynamic = "force-dynamic";
export const dynamicParams = false;
export const generateStaticParams = cityParams;
export const generateMetadata = (props: CityProps) => cityMetadata(trade, props);

export default function Page(props: CityProps) {
  return <ServiceCityPage trade={trade} {...props} />;
}
