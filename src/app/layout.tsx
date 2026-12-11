import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/newsreader";
import "./globals.css";
import "./experience.css";

export const metadata: Metadata = {
  title: "SavvySphere Academy | Learning Platform",
  description: "The SavvySphere Academy learning platform for professional data training.",
  icons: { icon: "/academy/academy-mark.webp" },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en-GB"><body>{children}</body></html>;
}
