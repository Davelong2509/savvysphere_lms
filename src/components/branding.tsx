import Image from "next/image";
import Link from "next/link";

export function Brand({ href = "/student" }: { href?: string }) {
  return <Link href={href} className="brand" aria-label="SavvySphere Academy home">
    <span className="brand-mark"><Image src="/academy/academy-mark.webp" alt="" width={40} height={36} /></span>
    <span className="brand-name">SavvySphere{" "}<span>ACADEMY</span></span>
  </Link>;
}
