export default {
  poweredByHeader: false,
  async rewrites() {
    const routes = ["healthz", "applications", "documents", "ai-coach", "discovery", "notifications", "jobs"];
    return [
      ...routes.map((path) => ({ source: "/api/" + path, destination: "http://core:3001/" + path })),
      { source: "/api/auth/:path*", destination: "http://core:3001/auth/:path*" },
    ];
  },
};
