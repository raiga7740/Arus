import { PublicInfo, publicInfoMetadata } from "@/components/public-info";

export function generateMetadata() {
  return publicInfoMetadata("/tentang");
}

export default function PublicPage() {
  return <PublicInfo path="/tentang" />;
}
