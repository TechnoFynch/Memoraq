import { ToastContainer } from '@/components/ui/ToastContainer';
import { AuthProvider } from '@/contexts/AuthContext';
import { DocumentRealtimeProvider } from '@/contexts/DocumentRealtimeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Memoraq — AI Document Knowledge Platform',
  description:
    'Upload, parse, chunk, and embed enterprise knowledge with Docling and pgvector.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#10131B] text-[#F5F5FA]">
        <ToastProvider>
          <AuthProvider>
            <DocumentRealtimeProvider>
              {children}
              <ToastContainer />
            </DocumentRealtimeProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
