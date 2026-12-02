/** @type {import('next').NextConfig} */
const nextConfig = {
  // needed so the Excel reader works inside the API route
  serverExternalPackages: ['read-excel-file', 'unzipper'],
};
export default nextConfig;

