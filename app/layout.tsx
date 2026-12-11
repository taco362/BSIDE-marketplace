import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Black_Han_Sans, IBM_Plex_Mono, IBM_Plex_Sans_KR } from "next/font/google";
import { AccountMenu } from "@/components/account/AccountMenu";
import { ConnectButton } from "@/components/wallet/ConnectButton";
import { SiteNav } from "./_components/SiteNav";
import "./globals.css";

// 한글 글리프는 Google이 나눈 구간(unicode-range)별로 필요한 부분만 내려받는다. 미리 받기는 라틴만 한다
const plexSans = IBM_Plex_Sans_KR({
  variable: "--font-plex-sans",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const blackHan = Black_Han_Sans({
  variable: "--font-black-han",
  weight: "400",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "B-SIDE",
  description: "독립 아티스트 굿즈 재판매와 창작자 수익 환원을 지원하는 NFT 기반 중고거래 플랫폼",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${plexSans.variable} ${blackHan.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <header className="border-b-2 border-ink">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <Link href="/" className="font-display text-2xl leading-none text-ink">
                B-SIDE
              </Link>
              <SiteNav />
            </div>
            <div className="flex items-center gap-3">
              {/* 계정 로그인(감정 기능, D17)은 세션 쿠키를 읽으므로 Suspense 안에서 따로 그린다 */}
              <Suspense fallback={null}>
                <AccountMenu />
              </Suspense>
              <ConnectButton />
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</div>
      </body>
    </html>
  );
}
