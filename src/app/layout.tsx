import type { Metadata } from "next";
import { auth } from "@/auth";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nexelt | Automatic Purchase Order Management",
  description: "Purchase order management for Nexelt Digital Private Limited",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const raw = session?.user as unknown as { name?: string; email?: string; roles?: string[] } | undefined;
  return (
    <html lang="en">
      <body>
        {raw?.name && raw.email ? (
          <AppShell user={{ name: raw.name, email: raw.email, roles: raw.roles ?? [] }}>{children}</AppShell>
        ) : children}
      </body>
    </html>
  );
}
