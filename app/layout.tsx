import type { Metadata } from "next";
import { Roboto_Flex, Roboto_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { Navbar } from "@/components/navbar";
import { ClickRipple } from "@/components/click-ripple";
import { SmoothScroll } from "@/components/smooth-scroll";

const robotoFlex = Roboto_Flex({
  variable: "--font-roboto-flex",
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
});

const robotoMono = Roboto_Mono({
  variable: "--font-roboto-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sean Paul Monton | Portfolio",
  description:
    "Founding Software Engineer at Amplify. Builds AI agents, and the systems Kalinga Spa and Laundry King MNL run on.",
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
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <Navbar />
          {children}
          <ClickRipple />
          <SmoothScroll />
        </ThemeProvider>
      </body>
    </html>
  );
}
