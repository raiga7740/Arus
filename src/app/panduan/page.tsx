import { PublicInfo, publicInfoMetadata } from "@/components/public-info";

export function generateMetadata() {
  return publicInfoMetadata("/panduan");
}

export default function PublicPage() {
  return <PublicInfo path="/panduan" />;
}
