export default {
  poweredByHeader: false,
  transpilePackages: ["@qaddem/contracts"],
  async rewrites() {
    const routes = ["healthz", "applications", "documents", "ai-coach", "discovery", "notifications", "jobs"];
    return [
      ...routes.map((path) => ({ source: "/api/" + path, destination: "http://core:3001/" + path })),
      { source: "/api/ai-coach/:path*", destination: "http://core:3001/ai-coach/:path*" },
      { source: "/api/jobs/:path*", destination: "http://core:3001/jobs/:path*" },
      { source: "/api/documents/:path*", destination: "http://core:3001/documents/:path*" },
      { source: "/api/applications/:path*", destination: "http://core:3001/applications/:path*" },
      { source: "/api/auth/:path*", destination: "http://core:3001/auth/:path*" },
    ];
  },
};
