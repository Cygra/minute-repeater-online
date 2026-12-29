import type { Metadata } from "next";
import "./globals.css";
import { GoogleAnalytics } from "@next/third-parties/google";

export const metadata: Metadata = {
  title: "三问腕表 · Minute Repeater",
  description: "转动表冠，拨动报时滑杆，在三维机芯中观察时间如何变成声音。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <GoogleAnalytics gaId="G-LFSHEWLSTL" />
      <body>{children}</body>
    </html>
  );
}
