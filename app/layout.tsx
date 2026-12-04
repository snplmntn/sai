import type { Metadata } from "next";
import { Roboto_Flex, Roboto_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { Navbar } from "@/components/navbar";
import { ClickRipple } from "@/components/click-ripple";
import { PageRuntime } from "@/components/page-runtime";

const robotoFlex = Roboto_Flex({
  variable: "--font-roboto-flex",
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
});

const robotoMono = Roboto_Mono({
  variable: "--font-roboto-mono",
  subsets: ["latin"],
});

const title = "Sean Paul Monton | Portfolio";
const description =
  "Founding Software Engineer at Amplify. Builds AI agents, and the systems Kalinga Spa and Laundry King MNL run on.";

// app/opengraph-image.png is the link preview card (the hero's first frame); Next adds its tags.
export const metadata: Metadata = {
  metadataBase: new URL("https://snplmntn.vercel.app"),
  title,
  description,
  openGraph: { title, description, url: "/", siteName: "Sean Paul Monton", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // next-themes sets the class on <html> before hydration, so React must not compare it.
    <html lang="en" className={`${robotoFlex.variable} ${robotoMono.variable}`} suppressHydrationWarning>
      <body>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <Navbar />
          {children}
          <ClickRipple />
          <PageRuntime />
        </ThemeProvider>
      </body>
    </html>
  );
}
