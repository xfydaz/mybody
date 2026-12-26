import "./globals.css";
import "./workspace.css";
export const metadata = {
  title: "我的小屋 · 私人工作空间",
  icons: { icon: "/icon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
