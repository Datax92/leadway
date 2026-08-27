import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { DemoBanner } from "@/components/DemoBanner";
import { GlobalLayout } from "@/components/GlobalLayout";

// Poppins is the typeface the approved teal design is drawn in. The CSS
// variable keeps its old name so every existing `--font-jakarta` reference
// in globals.css resolves without a sweep through the stylesheet.
const jakarta = Poppins({
  variable: "--font-jakarta",
  weight: ["300", "400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CRM System",
  description: "Lead Management & CRM Platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-background text-foreground" suppressHydrationWarning>
        <DemoBanner />
        <AuthProvider>
          <GlobalLayout>{children}</GlobalLayout>
        </AuthProvider>
      </body>
    </html>
  );
}