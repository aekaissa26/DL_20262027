/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Gzip can buffer Server-Sent Events; the answer stream must reach the browser token by token.
  compress: false,
};

export default nextConfig;
