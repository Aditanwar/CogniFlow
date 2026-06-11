import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CogniFlow AI | Autonomous ReAct Agent Platform",
  description: "Deploy, run, and inspect autonomous ReAct agents executing complex tool chains, built with FastAPI, LangChain, Redis, and Next.js.",
  keywords: ["AI Agents", "LangChain", "ReAct Framework", "OpenAI Tool Calling", "FastAPI", "Next.js", "Redis"],
  authors: [{ name: "CogniFlow Team" }],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans min-h-full h-full bg-[#08080c] text-[#f3f4f6] antialiased flex flex-col`}
      >
        {children}
      </body>
    </html>
  );
}
