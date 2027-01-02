import { SessionGuard } from "@/components/session-guard";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PrimeFit 50+",
  description: "Reviewed workout tracking, saved history and nutrition logs with optional daily goals for adults 50+."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{__html:
        'try{if(localStorage.getItem("pf-theme")==="light")document.documentElement.classList.add("light")}catch{}'
      }}/></head>
      <body className="font-sans antialiased">{children}<SessionGuard/></body>
    </html>
  );
}
