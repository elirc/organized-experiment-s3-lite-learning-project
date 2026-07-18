import "./globals.css";
import type { ReactNode } from "react";
import { Providers } from "./providers";

export const metadata = {
  title: "S3-lite Learning Project",
  description: "Distributed file storage system with tenant isolation and signed access."
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-sand text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
