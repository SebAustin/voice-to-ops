"use client";

import Link from "next/link";
import { CaptureScreen } from "@/features/capture/CaptureScreen";
import "@/features/dashboard/dashboard.css";

export default function NewJobPage() {
  return (
    <>
      <header className="dashboard-header">
        <Link href="/" className="dashboard-header__back">
          ← Dashboard
        </Link>
        <h1 className="dashboard-header__title">New Job</h1>
      </header>
      <CaptureScreen />
    </>
  );
}
