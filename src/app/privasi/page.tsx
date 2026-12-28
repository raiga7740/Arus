import { PublicInfo, publicInfoMetadata } from "@/components/public-info";

export function generateMetadata() {
  return publicInfoMetadata("/privasi");
}

export default function PublicPage() {
  return <PublicInfo path="/privasi" />;
}
