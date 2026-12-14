import React, { Suspense, lazy } from "react";
const HomeNovo = lazy(() => import("@/components/novo/HomeNovo"));
export default function Home() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#eef4ec" }} />}>
      <HomeNovo />
    </Suspense>
  );
}
