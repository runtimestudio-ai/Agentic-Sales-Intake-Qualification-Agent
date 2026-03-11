/** @type {import('next').NextConfig} */
const nextConfig = {
    // Allow API routes/rewrites if we need them, but currently
    // lib/api.ts hits localhost:8000 directly.
    reactStrictMode: true,
}

export default nextConfig
